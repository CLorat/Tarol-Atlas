import '@clorat/tarol-design/tokens.css';
import './atlas-theme.css';
import './app.css';
import { mount } from 'svelte';
import Root from './Root.svelte';
import { readSignIn, signIn } from './lib/signin';

// Entra ID when the host names it (D-78), else no sign-in in the browser: the host signs the requests in itself. With Entra ID
// the app shows the catalogue once signed in, else the sign-in page (D-120)
const state = await signIn(await readSignIn(), new URL(location.href));
const target = document.getElementById('app');
if (target) mount(Root, { target, props: { signIn: state } });
