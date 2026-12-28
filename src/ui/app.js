import { btn, icon, go, el } from './dom.js';
import './pages.js';
import './cv.js';
import './plan.js';
import './models.js';
const NAV = [['today', 'Today'], ['plan', 'Plan'], ['practice', 'Practice'], ['coding', 'Coding'], ['models', 'Models'], ['cv', 'CV'], ['jobs', 'Jobs'], ['interviews', 'Interviews'], ['feed', 'Feed']];
document.querySelector('#nav').append(...NAV.map(([to, t]) => { const b = btn([icon(to), el('span', {}, t)], () => go(to)); b.dataset.to = to; return b; }));
go('today');
