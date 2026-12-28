package expo.modules.arcanecloudsync

import androidx.credentials.CreatePasswordRequest
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPasswordOption
import androidx.credentials.PasswordCredential
import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.CreateCredentialNoCreateOptionException
import androidx.credentials.exceptions.CreateCredentialProviderConfigurationException
import androidx.credentials.exceptions.CreateCredentialUnsupportedException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.GetCredentialUnsupportedException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.gms.auth.blockstore.Blockstore
import com.google.android.gms.auth.blockstore.BlockstoreClient
import com.google.android.gms.auth.blockstore.DeleteBytesRequest
import com.google.android.gms.auth.blockstore.RetrieveBytesRequest
import com.google.android.gms.auth.blockstore.StoreBytesData
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.tasks.Task
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.Record
import io.github.expo.modules.v2.react.androidContext
import io.github.expo.modules.v2.react.currentActivity
import java.security.MessageDigest
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import org.json.JSONObject

private class BlockStoreUnavailableException :
  CodedException("ERR_UNAVAILABLE", "Block Store is unavailable", null)

private class BlockStoreException(cause: ApiException) :
  CodedException("ERR_BLOCK_STORE", cause.message, cause)

private class TooLargeException(size: Int) :
  CodedException("ERR_TOO_LARGE", "Item is $size bytes; Block Store allows ${BlockstoreClient.MAX_SIZE}", null)

@Record
data class CloudSyncStatus(val available: Boolean, val cloudBackup: Boolean)

@Record
data class SavedPassword(val username: String, val password: String)

@ExpoModule("ArcaneCloudSync")
class ArcaneCloudSyncModule : Module() {
  @JS
  suspend fun getStatus(): CloudSyncStatus = withContext(Dispatchers.IO) {
    if (!isPlayServicesAvailable()) return@withContext CloudSyncStatus(available = false, cloudBackup = false)
    val cloudBackup = try {
      blockStore { isEndToEndEncryptionAvailable }
    } catch (_: BlockStoreException) {
      false
    }
    CloudSyncStatus(available = true, cloudBackup = cloudBackup)
  }

  @JS
  @Suppress("UNUSED_PARAMETER")
  suspend fun getItem(service: String, account: String, accessGroup: String?): String? =
    withContext(Dispatchers.IO) {
      val key = keyFor(service, account)
      val request = RetrieveBytesRequest.Builder().setKeys(listOf(key)).build()
      val data = blockStore { retrieveBytes(request) }.blockstoreDataMap[key]
      data?.let { decode(it.bytes) }?.takeIf { it.service == service && it.account == account }?.value
    }

  @JS
  @Suppress("UNUSED_PARAMETER")
  suspend fun setItem(
    service: String,
    account: String,
    value: String,
    accessGroup: String?,
    accessible: String?
  ): Unit = withContext(Dispatchers.IO) {
    val bytes = JSONObject()
      .put("s", service)
      .put("a", account)
      .put("v", value)
      .toString()
      .toByteArray(Charsets.UTF_8)
    if (bytes.size > BlockstoreClient.MAX_SIZE) throw TooLargeException(bytes.size)
    val data = StoreBytesData.Builder()
      .setKey(keyFor(service, account))
      .setBytes(bytes)
      .setShouldBackupToCloud(true)
      .build()
    blockStore { storeBytes(data) }
    Unit
  }

  @JS
  @Suppress("UNUSED_PARAMETER")
  suspend fun deleteItem(service: String, account: String, accessGroup: String?): Unit =
    withContext(Dispatchers.IO) {
      val request = DeleteBytesRequest.Builder().setKeys(listOf(keyFor(service, account))).build()
      blockStore { deleteBytes(request) }
      Unit
    }

  @JS
  @Suppress("UNUSED_PARAMETER")
  suspend fun getAllItems(service: String, accessGroup: String?): Map<String, String> =
    withContext(Dispatchers.IO) { allItems(service).associate { it.account to it.value } }

  @JS
  @Suppress("UNUSED_PARAMETER")
  suspend fun listAccounts(service: String, accessGroup: String?): List<String> =
    withContext(Dispatchers.IO) { allItems(service).map { it.account } }

  @JS
  suspend fun savePassword(username: String, password: String): Boolean = withContext(Dispatchers.Main) {
    val activity = currentActivity ?: throw Exceptions.MissingActivity()
    try {
      CredentialManager.create(activity).createCredential(activity, CreatePasswordRequest(username, password))
      true
    } catch (error: CreateCredentialException) {
      when (error) {
        is CreateCredentialCancellationException,
        is CreateCredentialNoCreateOptionException,
        is CreateCredentialProviderConfigurationException,
        is CreateCredentialUnsupportedException -> false
        else -> throw CodedException("ERR_SAVE_PASSWORD", error.message ?: error.type, error)
      }
    }
  }

  @JS
  suspend fun getPassword(): SavedPassword? = withContext(Dispatchers.Main) {
    val activity = currentActivity ?: throw Exceptions.MissingActivity()
    try {
      val response =
        CredentialManager.create(activity).getCredential(activity, GetCredentialRequest(listOf(GetPasswordOption())))
      (response.credential as? PasswordCredential)?.let { SavedPassword(it.id, it.password) }
    } catch (error: GetCredentialException) {
      when (error) {
        is GetCredentialCancellationException,
        is NoCredentialException,
        is GetCredentialProviderConfigurationException,
        is GetCredentialUnsupportedException -> null
        else -> throw CodedException("ERR_GET_PASSWORD", error.message ?: error.type, error)
      }
    }
  }

  private data class Item(val service: String, val account: String, val value: String)

  private fun isPlayServicesAvailable(): Boolean =
    GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(androidContext) == ConnectionResult.SUCCESS

  private suspend fun <T> blockStore(call: BlockstoreClient.() -> Task<T>): T {
    if (!isPlayServicesAvailable()) throw BlockStoreUnavailableException()
    return try {
      Blockstore.getClient(androidContext).call().await()
    } catch (error: ApiException) {
      throw BlockStoreException(error)
    }
  }

  private suspend fun allItems(service: String): List<Item> {
    val request = RetrieveBytesRequest.Builder().setRetrieveAll(true).build()
    return blockStore { retrieveBytes(request) }.blockstoreDataMap.values
      .mapNotNull { decode(it.bytes) }
      .filter { it.service == service }
  }

  private fun decode(bytes: ByteArray): Item? = runCatching {
    val json = JSONObject(String(bytes, Charsets.UTF_8))
    Item(json.getString("s"), json.getString("a"), json.getString("v"))
  }.getOrNull()

  private fun keyFor(service: String, account: String): String {
    val digest = MessageDigest.getInstance("SHA-256").digest("$service\u0000$account".toByteArray(Charsets.UTF_8))
    return "arcane_" + digest.take(16).joinToString("") { "%02x".format(it) }
  }
}

private suspend fun <T> Task<T>.await(): T = suspendCancellableCoroutine { continuation ->
  addOnSuccessListener { continuation.resume(it) }
  addOnFailureListener { continuation.resumeWithException(it) }
  addOnCanceledListener { continuation.cancel() }
}
