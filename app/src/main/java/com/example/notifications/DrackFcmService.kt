package com.example.notifications

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class DrackFcmService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        FcmPushManager.onTokenRefreshed(applicationContext, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        FcmPushManager.handleRemotePayload(
            context = applicationContext,
            data = message.data,
            notificationTitle = message.notification?.title,
            notificationBody = message.notification?.body,
            source = PushSource.FCM_CLOUD,
        )
    }
}
