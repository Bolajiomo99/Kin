package com.bolaji.kin.reader

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Reads the words in a photo on the phone itself. The picture never leaves it. */
class KinReaderModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KinReader")

    AsyncFunction("readText") { uri: String, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      // Turns the photo the right way up from its own notes about how it was held.
      val image = try {
        InputImage.fromFilePath(context, Uri.parse(uri))
      } catch (e: Exception) {
        promise.reject("ERR_PICTURE", "Could not open the picture", e)
        return@AsyncFunction
      }
      val reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      reader.process(image)
        .addOnSuccessListener { found ->
          // Top to bottom, then left to right, the way a person would read the page.
          val blocks = found.textBlocks.sortedWith(compareBy({ (it.boundingBox?.top ?: 0) / 40 }, { it.boundingBox?.left ?: 0 }))
          promise.resolve(mapOf("text" to blocks.joinToString("\n") { it.text }, "lines" to blocks.sumOf { it.lines.size }))
        }
        .addOnFailureListener { e -> promise.reject("ERR_READ", "Could not read the picture", e) }
        .addOnCompleteListener { reader.close() }
    }
  }
}
