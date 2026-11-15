package com.example.ai

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.AgentRunLog
import com.example.data.ErpStore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

private const val TAG = "OrderAgentViewModel"

sealed interface AgentUiState {
    data object Idle : AgentUiState
    data class Running(val phaseLabel: String) : AgentUiState
    data class Success(val log: AgentRunLog) : AgentUiState
    data class Error(val message: String) : AgentUiState
}

class OrderAgentViewModel : ViewModel() {
    private val _uiState = MutableStateFlow<AgentUiState>(AgentUiState.Idle)
    val uiState: StateFlow<AgentUiState> = _uiState.asStateFlow()

    val isRunning: Boolean
        get() = _uiState.value is AgentUiState.Running

    fun runAgent(
        store: ErpStore,
        triggeredBySchedule: Boolean,
        onCompleted: (AgentRunLog) -> Unit = {},
    ) {
        if (_uiState.value is AgentUiState.Running) return
        val config = store.state.agentSchedule
        viewModelScope.launch {
            try {
                _uiState.value = AgentUiState.Running("Mengumpulkan antrean pesanan & stok...")
                val candidates = OrderAgentService.candidateOrders(store.state, config)
                if (candidates.isEmpty()) {
                    val emptyLog = store.recordAgentRun(
                        plan = AgentPlanResult(
                            summary = "Tidak ada pesanan kandidat yang perlu diproses pada antrean saat ini.",
                            riskAlert = null,
                            actions = emptyList(),
                        ),
                        triggeredBySchedule = triggeredBySchedule,
                        executeDirectly = config.autoProcessDirect,
                    )
                    _uiState.value = AgentUiState.Success(emptyLog)
                    onCompleted(emptyLog)
                    return@launch
                }

                _uiState.value = AgentUiState.Running("AI Agent Gemini menganalisis ${candidates.size} pesanan...")
                val plan = OrderAgentService.evaluateOrders(store, config)

                _uiState.value = AgentUiState.Running("Menerapkan keputusan ke pesanan...")
                val log = store.recordAgentRun(
                    plan = plan,
                    triggeredBySchedule = triggeredBySchedule,
                    executeDirectly = config.autoProcessDirect,
                )
                _uiState.value = AgentUiState.Success(log)
                onCompleted(log)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Order agent run failed", e)
                _uiState.value = AgentUiState.Error(
                    e.localizedMessage ?: "Gagal menjalankan AI Agent pemroses pesanan."
                )
            }
        }
    }

    fun clearError() {
        if (_uiState.value is AgentUiState.Error) {
            _uiState.value = AgentUiState.Idle
        }
    }
}
