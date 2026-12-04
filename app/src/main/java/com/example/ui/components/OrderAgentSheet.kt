package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.LocalShipping
import androidx.compose.material.icons.rounded.PauseCircle
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.ai.AgentUiState
import com.example.ai.OrderAgentService
import com.example.data.AgentOrderAction
import com.example.data.AgentOrderDecisionType
import com.example.data.AgentRunLog
import com.example.data.AgentScheduleConfig
import com.example.data.AgentWeekday
import com.example.data.ErpStore
import com.example.data.OrderStatus

private val workweekMonFri = setOf(
    AgentWeekday.MONDAY,
    AgentWeekday.TUESDAY,
    AgentWeekday.WEDNESDAY,
    AgentWeekday.THURSDAY,
    AgentWeekday.FRIDAY,
)

private val workweekTueSat = setOf(
    AgentWeekday.TUESDAY,
    AgentWeekday.WEDNESDAY,
    AgentWeekday.THURSDAY,
    AgentWeekday.FRIDAY,
    AgentWeekday.SATURDAY,
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OrderAgentSheet(
    store: ErpStore,
    agentState: AgentUiState,
    onRunNow: () -> Unit,
    onDismiss: () -> Unit,
    onMessage: (String) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val config = store.state.agentSchedule
    val candidates = OrderAgentService.candidateOrders(store.state, config)
    val isWorkdayToday = OrderAgentService.isScheduledWorkday(config)
    val inHoursToday = OrderAgentService.isWithinOperatingHours(config)
    val todayLabel = OrderAgentService.currentWeekdayLabel()
    val logs = store.state.agentLogs

    var activeSection by rememberSaveable { mutableIntStateOf(0) }
    var lastAutoSwitchedRunAt by rememberSaveable { mutableStateOf<Long?>(null) }

    LaunchedEffect(agentState) {
        if (agentState is AgentUiState.Success && agentState.log.runAt != lastAutoSwitchedRunAt) {
            lastAutoSwitchedRunAt = agentState.log.runAt
            activeSection = 1
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = scheme.background,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(start = 16.dp, end = 16.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            AgentHeroHeader(
                config = config,
                candidateCount = candidates.size,
                toProcessCount = candidates.count { it.status == OrderStatus.TO_PROCESS },
                unpaidCount = candidates.count { it.status == OrderStatus.UNPAID },
                readyCount = candidates.count { it.status == OrderStatus.READY_TO_SHIP },
                todayLabel = todayLabel,
                isWorkdayToday = isWorkdayToday,
                inHoursToday = inHoursToday,
                agentState = agentState,
                onToggleEnabled = { on -> store.updateAgentSchedule { it.copy(enabled = on) } },
                onRunNow = onRunNow,
            )

            AnimatedVisibility(
                visible = agentState is AgentUiState.Running,
                enter = expandVertically(spring(stiffness = Spring.StiffnessMediumLow)) + fadeIn(),
                exit = shrinkVertically(spring(stiffness = Spring.StiffnessMedium)) + fadeOut(),
            ) {
                val phase = (agentState as? AgentUiState.Running)?.phaseLabel.orEmpty()
                AgentExecutionStepper(phaseLabel = phase)
            }

            if (agentState is AgentUiState.Error) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = scheme.errorContainer,
                    border = BorderStroke(1.dp, scheme.error.copy(alpha = 0.4f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Rounded.ErrorOutline, contentDescription = null, tint = scheme.error)
                        Text(
                            agentState.message,
                            style = MaterialTheme.typography.bodySmall,
                            color = scheme.onErrorContainer,
                        )
                    }
                }
            }

            AgentWorkspaceTabs(
                activeSection = activeSection,
                logCount = logs.size,
                onSelect = { activeSection = it },
            )

            if (activeSection == 0) {
                AgentScheduleAndPolicyTab(
                    config = config,
                    onUpdateConfig = { transform -> store.updateAgentSchedule(transform) },
                    onMessage = onMessage,
                )
            } else {
                AgentLogsTab(
                    store = store,
                    logs = logs,
                    candidateCount = candidates.size,
                    isRunning = agentState is AgentUiState.Running,
                    onRunNow = onRunNow,
                    onMessage = onMessage,
                )
            }
        }
    }
}

@Composable
private fun AgentHeroHeader(
    config: AgentScheduleConfig,
    candidateCount: Int,
    toProcessCount: Int,
    unpaidCount: Int,
    readyCount: Int,
    todayLabel: String,
    isWorkdayToday: Boolean,
    inHoursToday: Boolean,
    agentState: AgentUiState,
    onToggleEnabled: (Boolean) -> Unit,
    onRunNow: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val running = agentState as? AgentUiState.Running

    val (badgeText, badgeColor) = when {
        running != null -> "BERJALAN" to scheme.primary
        config.enabled && isWorkdayToday && inHoursToday -> "AUTOPILOT AKTIF" to successColor()
        config.enabled -> "TERJADWAL" to scheme.primary
        else -> "STANDBY" to scheme.onSurfaceVariant
    }

    val heroBrush = Brush.linearGradient(
        colors = listOf(
            scheme.primaryContainer,
            scheme.primaryContainer,
        )
    )

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = Color.Transparent,
        border = BorderStroke(1.dp, scheme.primary.copy(alpha = if (config.enabled) 0.4f else 0.18f)),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier
                .background(heroBrush)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(
                    modifier = Modifier
                        .size(46.dp)
                        .background(scheme.primary, RoundedCornerShape(14.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        tint = scheme.onPrimary,
                        modifier = Modifier.size(24.dp),
                    )
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Box(
                            Modifier
                                .size(7.dp)
                                .background(badgeColor, CircleShape)
                        )
                        Text(
                            badgeText,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = badgeColor,
                        )
                    }
                    Text(
                        "AI Agent Pemroses Pesanan",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = scheme.onSurface,
                    )
                }
                Switch(
                    checked = config.enabled,
                    onCheckedChange = onToggleEnabled,
                    modifier = Modifier.testTag("agent_schedule_enabled_switch"),
                )
            }

            // Live 3-tile Operational Telemetry Strip
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(IntrinsicSize.Min),
            ) {
                HeroStatChip(
                    label = "Jadwal",
                    value = "${config.activeDays.size} hr/mgg",
                    hint = "$todayLabel · ${config.startHour.toString().padStart(2, '0')}:00–${config.endHour.toString().padStart(2, '0')}:00",
                    modifier = Modifier.weight(1f).fillMaxHeight(),
                )
                HeroStatChip(
                    label = "Antrean",
                    value = "$candidateCount siap",
                    hint = buildList {
                        if (toProcessCount > 0) add("$toProcessCount proses")
                        if (unpaidCount > 0) add("$unpaidCount bayar")
                        if (readyCount > 0) add("$readyCount kirim")
                    }.joinToString(" · ").ifEmpty { "Semua selesai" },
                    valueColor = if (candidateCount > 0) scheme.primary else successColor(),
                    modifier = Modifier.weight(1f).fillMaxHeight(),
                )
                HeroStatChip(
                    label = "Mode",
                    value = if (config.autoProcessDirect) "Langsung" else "Tinjau",
                    hint = if (config.autoProcessDirect) "Auto resi & status" else "Perlu konfirmasi",
                    modifier = Modifier.weight(1f).fillMaxHeight(),
                )
            }

            Button(
                onClick = onRunNow,
                enabled = running == null,
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 14.dp),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 52.dp)
                    .testTag("run_order_agent_button"),
            ) {
                if (running != null) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                        color = scheme.onPrimary,
                    )
                    Spacer(Modifier.width(10.dp))
                    Text(running.phaseLabel, maxLines = 1, overflow = TextOverflow.Ellipsis)
                } else {
                    Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        if (config.autoProcessDirect) "Jalankan Proses Langsung ($candidateCount)"
                        else "Analisis Batch Sekarang ($candidateCount)",
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        }
    }
}

@Composable
private fun HeroStatChip(
    label: String,
    value: String,
    hint: String,
    modifier: Modifier = Modifier,
    valueColor: Color = MaterialTheme.colorScheme.onSurface,
) {
    val scheme = MaterialTheme.colorScheme
    Column(
        modifier = modifier
            .background(scheme.surface.copy(alpha = 0.85f), RoundedCornerShape(14.dp))
            .border(1.dp, scheme.outlineVariant.copy(alpha = 0.65f), RoundedCornerShape(14.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant, maxLines = 1)
        Text(
            value,
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.Bold,
            color = valueColor,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            hint,
            style = MaterialTheme.typography.labelSmall,
            color = scheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun AgentExecutionStepper(phaseLabel: String) {
    val scheme = MaterialTheme.colorScheme
    val stepIndex = when {
        phaseLabel.contains("Menerapkan", ignoreCase = true) -> 2
        phaseLabel.contains("Gemini", ignoreCase = true) -> 1
        else -> 0
    }
    val steps = listOf("Pindai Antrean", "Evaluasi Gemini", "Eksekusi Status")

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = scheme.surface,
        border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.3f)),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            LinearProgressIndicator(
                progress = { (stepIndex + 1) / 3f },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(5.dp)
                    .clip(CircleShape),
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                steps.forEachIndexed { idx, title ->
                    val done = idx < stepIndex
                    val active = idx == stepIndex
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Box(
                            Modifier
                                .size(18.dp)
                                .background(
                                    when {
                                        done -> successColor()
                                        active -> scheme.primary
                                        else -> scheme.surfaceVariant
                                    },
                                    CircleShape,
                                ),
                            contentAlignment = Alignment.Center,
                        ) {
                            if (done) {
                                Icon(Icons.Rounded.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(12.dp))
                            } else {
                                Text(
                                    "${idx + 1}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (active) scheme.onPrimary else scheme.onSurfaceVariant,
                                )
                            }
                        }
                        Text(
                            title,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            color = when {
                                done -> successColor()
                                active -> scheme.primary
                                else -> scheme.onSurfaceVariant
                            },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AgentWorkspaceTabs(
    activeSection: Int,
    logCount: Int,
    onSelect: (Int) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(CircleShape)
            .background(scheme.surface)
            .border(1.dp, scheme.outlineVariant, CircleShape)
            .padding(4.dp)
            .selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        val scheduleSelected = activeSection == 0
        Row(
            modifier = Modifier
                .weight(1f)
                .heightIn(min = 44.dp)
                .clip(CircleShape)
                .background(if (scheduleSelected) scheme.primary else Color.Transparent)
                .selectable(selected = scheduleSelected, role = Role.Tab, onClick = { onSelect(0) })
                .padding(horizontal = 10.dp)
                .testTag("agent_tab_schedule"),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(
                Icons.Rounded.Tune,
                contentDescription = null,
                tint = if (scheduleSelected) scheme.onPrimary else scheme.onSurfaceVariant,
                modifier = Modifier.size(16.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                "Jadwal & Aturan",
                style = MaterialTheme.typography.labelLarge,
                color = if (scheduleSelected) scheme.onPrimary else scheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }

        val logsSelected = activeSection == 1
        Row(
            modifier = Modifier
                .weight(1f)
                .heightIn(min = 44.dp)
                .clip(CircleShape)
                .background(if (logsSelected) scheme.primary else Color.Transparent)
                .selectable(selected = logsSelected, role = Role.Tab, onClick = { onSelect(1) })
                .padding(horizontal = 10.dp)
                .testTag("agent_tab_logs"),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(
                Icons.Rounded.History,
                contentDescription = null,
                tint = if (logsSelected) scheme.onPrimary else scheme.onSurfaceVariant,
                modifier = Modifier.size(16.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                if (logCount > 0) "Riwayat ($logCount)" else "Riwayat",
                style = MaterialTheme.typography.labelLarge,
                color = if (logsSelected) scheme.onPrimary else scheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AgentScheduleAndPolicyTab(
    config: AgentScheduleConfig,
    onUpdateConfig: ((AgentScheduleConfig) -> AgentScheduleConfig) -> Unit,
    onMessage: (String) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // 5-Day-a-Week Workweek Matrix Card
        AppCard(Modifier.fillMaxWidth(), spacing = 12.dp) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(
                        "Hari Kerja Autopilot",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        "Pilih hingga 5 hari aktif per minggu",
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onSurfaceVariant,
                    )
                }
                StatusPill("${config.activeDays.size}/5 hari", scheme.primary)
            }

            // 7-day circular pill bar
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                AgentWeekday.entries.forEach { day ->
                    val selected = day in config.activeDays
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 56.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(if (selected) scheme.primary else scheme.surfaceVariant.copy(alpha = 0.55f))
                            .border(
                                1.dp,
                                if (selected) scheme.primary else scheme.outlineVariant,
                                RoundedCornerShape(14.dp),
                            )
                            .clickable {
                                onUpdateConfig { cur ->
                                    val next = if (selected) {
                                        if (cur.activeDays.size > 1) cur.activeDays - day else cur.activeDays
                                    } else {
                                        if (cur.activeDays.size >= 5) {
                                            onMessage("Maksimal 5 hari kerja per minggu; nonaktifkan hari lain dulu")
                                            cur.activeDays
                                        } else {
                                            cur.activeDays + day
                                        }
                                    }
                                    cur.copy(activeDays = next)
                                }
                            }
                            .padding(vertical = 8.dp)
                            .testTag("agent_day_${day.name.lowercase()}"),
                    ) {
                        Spacer(Modifier.weight(1f))
                        Text(
                            day.shortLabel,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = if (selected) scheme.onPrimary else scheme.onSurface,
                        )
                        Box(
                            Modifier
                                .size(6.dp)
                                .background(
                                    if (selected) scheme.onPrimary else Color.Transparent,
                                    CircleShape,
                                )
                        )
                        Spacer(Modifier.weight(1f))
                    }
                }
            }

            // Quick 5-day presets
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                PresetChip(
                    label = "Sen–Jum (Standar 5H)",
                    selected = config.activeDays == workweekMonFri,
                    onClick = { onUpdateConfig { it.copy(activeDays = workweekMonFri) } },
                )
                PresetChip(
                    label = "Sel–Sab (Shift 5H)",
                    selected = config.activeDays == workweekTueSat,
                    onClick = { onUpdateConfig { it.copy(activeDays = workweekTueSat) } },
                )
            }

            HorizontalDivider(color = scheme.outlineVariant)

            // Operating Hours Window
            Text(
                "Jam Operasional Harian",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
            )
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                listOf(
                    Triple(7, 16, "Pagi"),
                    Triple(8, 17, "Reguler"),
                    Triple(9, 18, "Siang"),
                ).forEach { (start, end, tag) ->
                    val chosen = config.startHour == start && config.endHour == end
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = if (chosen) scheme.primaryContainer else scheme.surfaceVariant.copy(alpha = 0.45f),
                        border = BorderStroke(
                            1.dp,
                            if (chosen) scheme.primary else scheme.outlineVariant,
                        ),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 52.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .clickable { onUpdateConfig { it.copy(startHour = start, endHour = end) } },
                    ) {
                        Column(
                            Modifier.padding(horizontal = 8.dp, vertical = 8.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(
                                    Icons.Rounded.Schedule,
                                    contentDescription = null,
                                    tint = if (chosen) scheme.primary else scheme.onSurfaceVariant,
                                    modifier = Modifier.size(14.dp),
                                )
                                Text(
                                    tag,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (chosen) scheme.primary else scheme.onSurfaceVariant,
                                )
                            }
                            Text(
                                "${start.toString().padStart(2, '0')}–${end.toString().padStart(2, '0')}",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = if (chosen) scheme.onPrimaryContainer else scheme.onSurface,
                            )
                        }
                    }
                }
            }
        }

        // Execution Rules Card
        AppCard(Modifier.fillMaxWidth(), spacing = 10.dp) {
            Text(
                "Aturan Eksekusi Agen",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
            )
            AgentPolicyCard(
                icon = Icons.Rounded.Bolt,
                iconTint = scheme.primary,
                title = "Eksekusi langsung status pesanan",
                subtitle = "Otomatis terbitkan nomor resi & majukan status tanpa konfirmasi manual.",
                checked = config.autoProcessDirect,
                onCheckedChange = { on -> onUpdateConfig { it.copy(autoProcessDirect = on) } },
            )
            AgentPolicyCard(
                icon = Icons.Rounded.Payments,
                iconTint = warningColor(),
                title = "Konfirmasi otomatis Belum Bayar",
                subtitle = "Majukan pesanan Belum Bayar ke Perlu Diproses bila stok mencukupi.",
                checked = config.autoConfirmUnpaid,
                onCheckedChange = { on -> onUpdateConfig { it.copy(autoConfirmUnpaid = on) } },
            )
            AgentPolicyCard(
                icon = Icons.Rounded.LocalShipping,
                iconTint = successColor(),
                title = "Lanjutkan Siap Kirim → Kurir",
                subtitle = "Serahkan pesanan Siap Kirim ke kurir & catat pengurangan stok fisik.",
                checked = config.autoAdvanceShipped,
                onCheckedChange = { on -> onUpdateConfig { it.copy(autoAdvanceShipped = on) } },
            )
        }
    }
}

@Composable
private fun PresetChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    Surface(
        shape = CircleShape,
        color = if (selected) scheme.primaryContainer else scheme.surfaceVariant.copy(alpha = 0.45f),
        border = BorderStroke(1.dp, if (selected) scheme.primary else scheme.outlineVariant),
        modifier = Modifier
            .heightIn(min = 38.dp)
            .clip(CircleShape)
            .clickable(onClick = onClick),
    ) {
        Row(
            Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            if (selected) {
                Icon(Icons.Rounded.Check, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(14.dp))
            }
            Text(
                label,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                color = if (selected) scheme.onPrimaryContainer else scheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun AgentPolicyCard(
    icon: ImageVector,
    iconTint: Color,
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = if (checked) iconTint.copy(alpha = 0.06f) else scheme.surfaceVariant.copy(alpha = 0.35f),
        border = BorderStroke(
            1.dp,
            if (checked) iconTint.copy(alpha = 0.3f) else scheme.outlineVariant,
        ),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(
                Modifier
                    .size(36.dp)
                    .background(iconTint.copy(alpha = 0.14f), CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(18.dp))
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                Text(subtitle, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
            }
            Switch(checked = checked, onCheckedChange = onCheckedChange)
        }
    }
}

@Composable
private fun AgentLogsTab(
    store: ErpStore,
    logs: List<AgentRunLog>,
    candidateCount: Int,
    isRunning: Boolean,
    onRunNow: () -> Unit,
    onMessage: (String) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    if (logs.isEmpty()) {
        AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(24.dp), spacing = 12.dp) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                IconBubble(Icons.Rounded.AutoAwesome)
                Column(Modifier.weight(1f)) {
                    Text(
                        "Belum Ada Riwayat Agen",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        "Jalankan AI Agent untuk mulai mengevaluasi dan memproses $candidateCount pesanan kandidat.",
                        style = MaterialTheme.typography.bodySmall,
                        color = scheme.onSurfaceVariant,
                    )
                }
            }
            OutlinedButton(
                shape = ControlShape,
                onClick = onRunNow,
                enabled = !isRunning,
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp),
            ) {
                Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Jalankan Analisis Pertama")
            }
        }
        return
    }

    var expandedLogId by remember(logs.firstOrNull()?.id) { mutableStateOf(logs.firstOrNull()?.id) }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        logs.take(10).forEachIndexed { idx, log ->
            AgentRunResultCard(
                store = store,
                log = log,
                isLatest = idx == 0,
                expanded = expandedLogId == log.id,
                onToggleExpand = {
                    expandedLogId = if (expandedLogId == log.id) null else log.id
                },
                onMessage = onMessage,
            )
        }
    }
}

@Composable
private fun AgentRunResultCard(
    store: ErpStore,
    log: AgentRunLog,
    isLatest: Boolean,
    expanded: Boolean,
    onToggleExpand: () -> Unit,
    onMessage: (String) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val pendingActions = log.actions.filter { act -> isActionStillEligible(store, act) }

    AppCard(
        modifier = Modifier.fillMaxWidth(),
        borderColor = if (isLatest) scheme.primary.copy(alpha = 0.35f) else scheme.outlineVariant,
        spacing = 10.dp,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .clickable(onClick = onToggleExpand)
                .padding(vertical = 2.dp),
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        if (log.triggeredBySchedule) "Eksekusi Terjadwal" else "Eksekusi Manual",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                    if (isLatest) {
                        StatusPill("Terbaru", scheme.primary)
                    }
                }
                Text(dateTime(log.runAt), style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
            }
            Icon(
                if (expanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                contentDescription = if (expanded) "Tutup detail" else "Buka detail",
                tint = scheme.onSurfaceVariant,
            )
        }

        Text(log.summary, style = MaterialTheme.typography.bodySmall)

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StatusPill("${log.processedCount} diproses", successColor())
            if (log.heldCount > 0) StatusPill("${log.heldCount} ditahan", warningColor())
            if (pendingActions.isNotEmpty()) StatusPill("${pendingActions.size} siap diterapkan", scheme.primary)
        }

        AnimatedVisibility(
            visible = expanded,
            enter = expandVertically(spring(stiffness = Spring.StiffnessMediumLow)) + fadeIn(),
            exit = shrinkVertically(spring(stiffness = Spring.StiffnessMedium)) + fadeOut(),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 4.dp)) {
                log.riskAlert?.let { risk ->
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = warningColor().copy(alpha = 0.12f),
                        border = BorderStroke(1.dp, warningColor().copy(alpha = 0.35f)),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            Modifier.padding(10.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Rounded.WarningAmber, contentDescription = null, tint = warningColor(), modifier = Modifier.size(18.dp))
                            Text(risk, style = MaterialTheme.typography.labelSmall, color = scheme.onSurface)
                        }
                    }
                }

                if (pendingActions.size > 1) {
                    SoftButton(
                        onClick = {
                            var applied = 0
                            pendingActions.forEach { act ->
                                if (store.applyAgentActionDirect(act)) applied++
                            }
                            onMessage("$applied keputusan AI Agent berhasil diterapkan")
                        },
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Icon(Icons.Rounded.Bolt, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Terapkan Semua Saran (${pendingActions.size})")
                    }
                }

                log.actions.take(15).forEach { act ->
                    val stillActionable = isActionStillEligible(store, act)
                    val isHold = act.decision == AgentOrderDecisionType.HOLD
                    val accent = if (isHold) warningColor() else successColor()
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = scheme.surfaceVariant.copy(alpha = 0.45f),
                        border = BorderStroke(1.dp, scheme.outlineVariant.copy(alpha = 0.7f)),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Box(
                                Modifier
                                    .size(32.dp)
                                    .background(accent.copy(alpha = 0.14f), CircleShape),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    if (isHold) Icons.Rounded.PauseCircle else Icons.Rounded.CheckCircle,
                                    contentDescription = null,
                                    tint = accent,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    CodeText(act.externalId)
                                    if (act.priority == "HIGH") {
                                        StatusPill("PRIORITAS", scheme.error)
                                    }
                                }
                                Text(
                                    act.decision.label,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Text(act.reason, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                            }
                            if (act.executed) {
                                StatusPill("Selesai", successColor())
                            } else if (stillActionable) {
                                OutlinedButton(
                                    shape = ControlShape,
                                    onClick = {
                                        if (store.applyAgentActionDirect(act)) {
                                            onMessage("${act.externalId}: ${act.decision.label} diterapkan")
                                        }
                                    },
                                    modifier = Modifier.heightIn(min = 48.dp),
                                ) {
                                    Text("Terapkan")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun isActionStillEligible(store: ErpStore, act: AgentOrderAction): Boolean {
    val currentOrder = store.state.orders.firstOrNull { it.id == act.orderId } ?: return false
    return when (act.decision) {
        AgentOrderDecisionType.CONFIRM_PAYMENT -> currentOrder.status == OrderStatus.UNPAID
        AgentOrderDecisionType.ARRANGE_SHIPMENT -> currentOrder.status == OrderStatus.TO_PROCESS
        AgentOrderDecisionType.HAND_TO_COURIER -> currentOrder.status == OrderStatus.READY_TO_SHIP
        AgentOrderDecisionType.HOLD -> false
    }
}

@Composable
private fun StatusPill(label: String, color: Color) {
    Box(
        Modifier
            .background(color.copy(alpha = 0.14f), CircleShape)
            .padding(horizontal = 9.dp, vertical = 4.dp)
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = color, fontWeight = FontWeight.SemiBold)
    }
}
