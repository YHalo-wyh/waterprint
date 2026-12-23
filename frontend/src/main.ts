import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import './style.css';
import './gallery.css';
import './hotwater.css';
import './account.css';

createApp(App).use(createPinia()).mount('#app');
