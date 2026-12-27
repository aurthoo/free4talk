import { mountApp } from '@free4talk/app-runtime';
import { App } from './App';
import '@free4talk/ui/styles.css';
import './styles.css';

mountApp(globalThis.document.getElementById('root'), App);
