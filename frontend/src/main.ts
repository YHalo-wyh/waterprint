import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import './styles/base.css';
import './styles/scenes.css';
import './styles/report.css';
import './styles/account.css';
import './styles/toolbar.css';

createApp(App).use(createPinia()).mount('#app');
