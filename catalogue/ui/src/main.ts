import '@clorat/tarol-design/tokens.css';
import './atlas-theme.css';
import './app.css';
import { mount } from 'svelte';
import Root from './Root.svelte';

const target = document.getElementById('app');
if (target) mount(Root, { target });
