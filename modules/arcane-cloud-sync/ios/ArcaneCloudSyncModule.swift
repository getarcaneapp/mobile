import ExpoModulesCore
import Foundation
import Security

@Record
struct CloudSyncStatus {
  var available: Bool
  var cloudBackup: Bool
}

@ExpoModule("ArcaneCloudSync")
public final class ArcaneCloudSyncModule: Module {
  private let queue = DispatchQueue(label: "app.getarcane.mobile.cloud-sync", qos: .userInitiated)

  @JS
  func getStatus() async throws -> CloudSyncStatus {
    try await onQueue {
      let available = Keychain.isAvailable()
      return CloudSyncStatus(available: available, cloudBackup: available)
    }
  }

  @JS
  func getItem(service: String, account: String, accessGroup: String?) async throws -> String? {
    try await onQueue {
      try Keychain.value(service: service, account: account, accessGroup: accessGroup)
    }
  }

  @JS
  func setItem(
    service: String, account: String, value: String, accessGroup: String?, accessible: String?
  ) async throws {
    try await onQueue {
      try Keychain.set(
        value, service: service, account: account, accessGroup: accessGroup, accessible: accessible)
    }
  }

  @JS
  func deleteItem(service: String, account: String, accessGroup: String?) async throws {
    try await onQueue {
      try Keychain.delete(service: service, account: account, accessGroup: accessGroup)
    }
  }

  @JS
  func getAllItems(service: String, accessGroup: String?) async throws -> [String: String] {
    try await onQueue {
      try Keychain.values(service: service, accessGroup: accessGroup)
    }
  }

  @JS
  func listAccounts(service: String, accessGroup: String?) async throws -> [String] {
    try await onQueue {
      try Keychain.accounts(service: service, accessGroup: accessGroup)
    }
  }

  @JavaScriptActor
  private func onQueue<Value: Sendable>(_ work: @escaping @Sendable () throws -> Value) async throws -> Value {
    try await withCheckedThrowingContinuation { continuation in
      queue.async { continuation.resume(with: Swift.Result(catching: work)) }
    }
  }
}

private enum Keychain {
  private static let probeService = "app.getarcane.mobile.cloud-sync.probe"

  static func isAvailable() -> Bool {
    var query = baseQuery(service: probeService, account: nil, accessGroup: nil)
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    let status = SecItemCopyMatching(query as CFDictionary, nil)
    return status == errSecSuccess || status == errSecItemNotFound
  }

  static func value(service: String, account: String, accessGroup: String?) throws -> String? {
    var query = baseQuery(service: service, account: account, accessGroup: accessGroup)
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    query[kSecReturnData as String] = true

    var result: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &result)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let data = result as? Data else {
      throw KeychainException(status == errSecSuccess ? errSecDecode : status)
    }
    guard let value = String(data: data, encoding: .utf8) else {
      throw KeychainException(errSecDecode)
    }
    return value
  }

  static func set(
    _ value: String, service: String, account: String, accessGroup: String?, accessible: String?
  ) throws {
    let query = baseQuery(service: service, account: account, accessGroup: accessGroup)
    var update: [String: Any] = [kSecValueData as String: Data(value.utf8)]
    let protection = try accessibility(accessible)
    if accessible == "whenUnlocked" {
      update[kSecAttrAccessible as String] = protection
    }

    let updateStatus = SecItemUpdate(query as CFDictionary, update as CFDictionary)
    if updateStatus == errSecSuccess { return }
    guard updateStatus == errSecItemNotFound else { throw KeychainException(updateStatus) }

    var item = query
    update.forEach { item[$0.key] = $0.value }
    item[kSecAttrAccessible as String] = protection
    let addStatus = SecItemAdd(item as CFDictionary, nil)
    if addStatus == errSecDuplicateItem {
      let retryStatus = SecItemUpdate(query as CFDictionary, update as CFDictionary)
      guard retryStatus == errSecSuccess else { throw KeychainException(retryStatus) }
      return
    }
    guard addStatus == errSecSuccess else { throw KeychainException(addStatus) }
  }

  static func delete(service: String, account: String, accessGroup: String?) throws {
    let query = baseQuery(service: service, account: account, accessGroup: accessGroup)
    let status = SecItemDelete(query as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else { throw KeychainException(status) }
  }

  static func values(service: String, accessGroup: String?) throws -> [String: String] {
    var values: [String: String] = [:]
    for item in try matchAll(service: service, accessGroup: accessGroup, returnData: true) {
      guard let account = item[kSecAttrAccount as String] as? String,
        let data = item[kSecValueData as String] as? Data,
        let value = String(data: data, encoding: .utf8)
      else { continue }
      values[account] = value
    }
    return values
  }

  static func accounts(service: String, accessGroup: String?) throws -> [String] {
    try matchAll(service: service, accessGroup: accessGroup, returnData: false)
      .compactMap { $0[kSecAttrAccount as String] as? String }
  }

  private static func baseQuery(service: String, account: String?, accessGroup: String?) -> [String: Any] {
    var query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrSynchronizable as String: kCFBooleanTrue as Any,
    ]
    if let account { query[kSecAttrAccount as String] = account }
    if let accessGroup, !accessGroup.isEmpty { query[kSecAttrAccessGroup as String] = accessGroup }
    return query
  }

  private static func accessibility(_ value: String?) throws -> CFString {
    switch value {
    case nil, "afterFirstUnlock": return kSecAttrAccessibleAfterFirstUnlock
    case "whenUnlocked": return kSecAttrAccessibleWhenUnlocked
    case let other?: throw InvalidAccessibilityException(other)
    }
  }

  private static func matchAll(service: String, accessGroup: String?, returnData: Bool) throws -> [[String: Any]] {
    var query = baseQuery(service: service, account: nil, accessGroup: accessGroup)
    query[kSecMatchLimit as String] = kSecMatchLimitAll
    query[kSecReturnAttributes as String] = kCFBooleanTrue as Any
    if returnData { query[kSecReturnData as String] = kCFBooleanTrue as Any }

    var result: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &result)
    if status == errSecItemNotFound { return [] }
    guard status == errSecSuccess else { throw KeychainException(status) }
    if let matches = result as? [[String: Any]] { return matches }
    if let match = result as? [String: Any] { return [match] }
    throw KeychainException(errSecDecode)
  }
}

private final class KeychainException: GenericException<OSStatus>, @unchecked Sendable {
  override var code: String { "ERR_KEYCHAIN" }
  override var reason: String {
    let message = SecCopyErrorMessageString(param, nil) as String? ?? "Unknown error"
    return "Keychain error \(param): \(message)"
  }
}

private final class InvalidAccessibilityException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_INVALID_ACCESSIBLE" }
  override var reason: String { "Unsupported keychain accessibility '\(param)'" }
}
