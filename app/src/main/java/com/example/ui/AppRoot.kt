package com.example.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import com.example.data.ErpStore
import com.example.data.OrderStatus
import com.example.ui.screens.DashboardScreen
import com.example.ui.screens.LoginScreen
import com.example.ui.screens.MoreScreen
import com.example.ui.screens.OrdersScreen
import com.example.ui.screens.ProductsScreen
import com.example.ui.screens.StockScreen
import com.example.ui.web.WebAppScreen
import kotlinx.coroutines.launch

private enum class Tab(val label: String, val icon: ImageVector) {
    DASHBOARD("Dashboard", Icons.Filled.Home),
    ORDERS("Pesanan", Icons.AutoMirrored.Filled.List),
    STOCK("Stok", Icons.Filled.Build),
    PRODUCTS("Produk", Icons.Filled.ShoppingCart),
    MORE("Lainnya", Icons.Filled.Menu),
}

@Composable
fun AppRoot(webUrl: String) {
    val store = remember { ErpStore() }
    var userEmail by rememberSaveable { mutableStateOf<String?>(null) }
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
    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        bottomBar = {
            NavigationBar {
                Tab.entries.forEach { t ->
                    NavigationBarItem(
                        selected = tab == t,
                        onClick = { tab = t },
                        icon = {
                            if (t == Tab.ORDERS && toProcess > 0) {
                                BadgedBox(badge = { Badge { Text(toProcess.toString()) } }) { Icon(t.icon, contentDescription = null) }
                            } else {
                                Icon(t.icon, contentDescription = null)
                            }
                        },
                        label = { Text(t.label) }
                    )
                }
            }
        }
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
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
}
