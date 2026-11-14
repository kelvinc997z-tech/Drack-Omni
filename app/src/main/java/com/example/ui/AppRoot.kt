package com.example.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.MoreHoriz
import androidx.compose.material.icons.rounded.Sell
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.ErpStore
import com.example.data.OrderStatus
import com.example.ui.components.LocalBottomBarInset
import com.example.ui.components.isDarkTheme
import com.example.ui.screens.DashboardScreen
import com.example.ui.screens.LoginScreen
import com.example.ui.screens.MoreScreen
import com.example.ui.screens.OrdersScreen
import com.example.ui.screens.ProductsScreen
import com.example.ui.screens.StockScreen
import com.example.ui.theme.NavActive
import com.example.ui.theme.NavBar
import com.example.ui.theme.NavBarDarkTheme
import com.example.ui.theme.NavIcon
import com.example.ui.theme.White
import com.example.ui.web.WebAppScreen
import kotlinx.coroutines.launch

private enum class Tab(val label: String, val icon: ImageVector) {
    DASHBOARD("Dashboard", Icons.Rounded.GridView),
    ORDERS("Pesanan", Icons.AutoMirrored.Rounded.ReceiptLong),
    STOCK("Stok", Icons.Rounded.Inventory2),
    PRODUCTS("Produk", Icons.Rounded.Sell),
    MORE("Lainnya", Icons.Rounded.MoreHoriz),
}

private val BarHeight = 68.dp
private val BarBottomMargin = 14.dp

@Composable
fun AppRoot(webUrl: String, initialEmail: String? = null) {
    val store = remember { ErpStore() }
    var userEmail by rememberSaveable { mutableStateOf(initialEmail) }
    var tab by rememberSaveable { mutableStateOf(Tab.DASHBOARD) }
    var orderFilter by rememberSaveable { mutableStateOf<OrderStatus?>(OrderStatus.TO_PROCESS) }
    var showWeb by rememberSaveable { mutableStateOf(false) }
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val message: (String) -> Unit = { text -> scope.launch { snackbar.showSnackbar(text) } }

    val email = userEmail
    if (email == null) {
        LoginScreen(onLogin = { userEmail = it })
        return
    }

    if (showWeb) {
        WebAppScreen(baseUrl = webUrl, startPath = "/dashboard", onExit = { showWeb = false })
        return
    }

    BackHandler(enabled = tab != Tab.DASHBOARD) { tab = Tab.DASHBOARD }

    val toProcess = store.state.orders.count { it.status == OrderStatus.TO_PROCESS }
    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize()) {
            // Content scrolls under the floating bar; screens add LocalBottomBarInset to their bottom padding.
            CompositionLocalProvider(LocalBottomBarInset provides BarHeight + BarBottomMargin) {
                Box(Modifier.fillMaxSize().statusBarsPadding()) {
                    when (tab) {
                        Tab.DASHBOARD -> DashboardScreen(
                            store = store,
                            onOpenOrders = { st -> orderFilter = st; tab = Tab.ORDERS },
                            onPulled = { n -> message("$n pesanan baru ditarik dari marketplace") }
                        )
                        Tab.ORDERS -> OrdersScreen(store, orderFilter, onStatusChange = { orderFilter = it }, onMessage = message)
                        Tab.STOCK -> StockScreen(store, onMessage = message)
                        Tab.PRODUCTS -> ProductsScreen(store)
                        Tab.MORE -> MoreScreen(
                            store = store,
                            userEmail = email,
                            webUrl = webUrl,
                            onOpenWeb = { showWeb = true },
                            onLogout = { userEmail = null; tab = Tab.DASHBOARD },
                            onMessage = message
                        )
                    }
                }
            }
            SnackbarHost(
                snackbar,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .navigationBarsPadding()
                    .padding(bottom = BarHeight + BarBottomMargin + 8.dp)
            )
            FloatingNavBar(
                selected = tab,
                ordersBadge = toProcess,
                onSelect = { tab = it },
                modifier = Modifier.align(Alignment.BottomCenter)
            )
        }
    }
}

@Composable
private fun FloatingNavBar(selected: Tab, ordersBadge: Int, onSelect: (Tab) -> Unit, modifier: Modifier = Modifier) {
    val barColor = if (isDarkTheme()) NavBarDarkTheme else NavBar
    Surface(
        color = barColor,
        shape = CircleShape,
        shadowElevation = 10.dp,
        modifier = modifier
            .navigationBarsPadding()
            .padding(start = 20.dp, end = 20.dp, bottom = BarBottomMargin)
            .widthIn(max = 480.dp)
            .fillMaxWidth()
            .height(BarHeight)
    ) {
        Row(
            Modifier.padding(horizontal = 8.dp).selectableGroup(),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Tab.entries.forEach { t ->
                NavItem(
                    tab = t,
                    selected = t == selected,
                    badge = if (t == Tab.ORDERS) ordersBadge else 0,
                    onClick = { onSelect(t) }
                )
            }
        }
    }
}

@Composable
private fun NavItem(tab: Tab, selected: Boolean, badge: Int, onClick: () -> Unit) {
    val bg by animateColorAsState(if (selected) NavActive else Color.Transparent, label = "navBg")
    val description = if (badge > 0) "${tab.label}, $badge perlu diproses" else tab.label
    Box(
        Modifier
            .size(52.dp)
            .background(bg, CircleShape)
            .selectable(selected = selected, role = Role.Tab, onClick = onClick)
            .semantics { contentDescription = description; this.selected = selected; role = Role.Tab },
        contentAlignment = Alignment.Center
    ) {
        Icon(tab.icon, contentDescription = null, tint = if (selected) White else NavIcon, modifier = Modifier.size(24.dp))
        if (badge > 0) {
            Text(
                if (badge > 99) "99+" else badge.toString(),
                color = White,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(top = 4.dp, end = 2.dp)
                    .background(Color(0xFFDC2626), CircleShape)
                    .padding(horizontal = 5.dp, vertical = 0.dp)
                    .clearAndSetSemantics { }
            )
        }
    }
}
