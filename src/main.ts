import './assets/main.css'

import { createApp } from 'vue'

import App from './App.vue'
import { parseAppEnv } from './app/env'
import { i18n } from './app/i18n'
import { router } from './app/router'

// Stops here, naming the setting, if this copy of the app was built without one.
parseAppEnv(import.meta.env)

createApp(App).use(i18n).use(router).mount('#app')
