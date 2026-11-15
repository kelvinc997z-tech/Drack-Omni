package com.example.ai

import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.generationConfig
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class AiSpeedProfile(
    val modelName: String,
    val shortLabel: String,
    val description: String,
) {
    FAST(
        modelName = "gemini-3.5-flash-lite",
        shortLabel = "Flash-Lite (Cepat)",
        description = "Model workhorse ultra-cepat seri Gemini 3. Direkomendasikan agar respons JSON < 10 detik dan tidak timeout.",
    ),
    BALANCED(
        modelName = "gemini-3.8-flash",
        shortLabel = "3.8 Flash (Mendalam)",
        description = "Model flagship serba guna untuk penalaran mendalam; waktu respons lebih lama pada payload besar.",
    ),
}

object AiModelConfig {
    private val _profile = MutableStateFlow(AiSpeedProfile.FAST)
    val profile: StateFlow<AiSpeedProfile> = _profile.asStateFlow()

    val currentProfile: AiSpeedProfile
        get() = _profile.value

    val currentModelName: String
        get() = _profile.value.modelName

    fun setProfile(next: AiSpeedProfile) {
        _profile.value = next
    }
}

class LazyJsonModelPair(
    private val schema: Schema,
    private val temperature: Float = 0.2f,
    private val maxOutputTokens: Int = 1536,
) {
    private val fastModel: GenerativeModel by lazy {
        buildModel(AiSpeedProfile.FAST.modelName)
    }

    private val balancedModel: GenerativeModel by lazy {
        buildModel(AiSpeedProfile.BALANCED.modelName)
    }

    private fun buildModel(modelName: String): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = modelName,
            generationConfig = generationConfig {
                responseMimeType = "application/json"
                responseSchema = schema
                this.temperature = this@LazyJsonModelPair.temperature
                this.maxOutputTokens = this@LazyJsonModelPair.maxOutputTokens
            },
        )

    fun activeModel(): GenerativeModel = when (AiModelConfig.currentProfile) {
        AiSpeedProfile.FAST -> fastModel
        AiSpeedProfile.BALANCED -> balancedModel
    }
}
