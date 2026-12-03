import { state, s, esc, text, localizeValue } from './core.js';
import { getLanguage } from './strings.js';

function recentFoundReports() {
    return state.items.filter(report => report.type === 'FOUND' && ['OPEN', 'CLAIMED'].includes(report.status))
        .sort((a, b) => b.createdAt - a.createdAt).slice(0, 5)
        .map(({ id, title, zone, createdAt }) => ({ id, title, zone, createdAt }));
}

export function homeHeadline() {
    const copy = s.homeMotion;
    return `<h1 class="home-title"><span class="sr-only">${esc(copy.headline)}</span><span class="home-headline" lang="${getLanguage()}" aria-hidden="true"><span class="home-headline__lead">${esc(copy.lead)}</span><span class="home-headline__line">${copy.verb ? `<span>${esc(copy.verb)}</span>` : ''}<span class="home-headline__words">${copy.words.map((word, i) => `<em class="home-headline__word${i === 0 ? ' is-current' : ''}">${esc(word)}</em>`).join('')}</span></span></span></h1>`;
}

function postedTime(timestamp) {
    const age = Date.now() - timestamp;
    if (!Number.isFinite(timestamp) || timestamp <= 0 || age < 0) return '';
    const locale = getLanguage() === 'bn' ? 'bn-BD' : 'en-GB';
    let label = s.homeMotion.justPosted;
    if (age >= 60000) {
        const time = age < 86400000
            ? new Intl.RelativeTimeFormat(locale, { style: 'short', numeric: 'always' }).format(-Math.floor(age / (age < 3600000 ? 60000 : 3600000)), age < 3600000 ? 'minute' : 'hour')
            : new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric' }).format(timestamp);
        label = s.homeMotion.posted.replace('{time}', time);
    }
    return `<time datetime="${new Date(timestamp).toISOString()}">${esc(label)}</time>`;
}

function activityContents(report) {
    const place = s.homeMotion.reportedFoundAt.replace('{place}', localizeValue(report.zone || s.copyCampusCommunity));
    return `<strong>${text(report.title)}</strong><span class="home-activity__meta"><span>${esc(place)}</span>${postedTime(report.createdAt)}</span>`;
}

function playbackIcon(paused) {
    return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paused ? 'm9 5 11 7-11 7Z' : 'M9 5v14m6-14v14'}"/></svg>`;
}

export function homeActivity() {
    const [report] = recentFoundReports();
    return `<div class="home-activity" role="group" aria-label="${esc(s.homeMotion.recentActivity)}"><span class="home-activity__dot" aria-hidden="true"></span>${report
        ? `<a class="home-activity__link" href="#detail/${encodeURIComponent(report.id)}">${activityContents(report)}</a>`
        : `<span class="home-activity__empty">${esc(s.homeMotion.empty)}</span>`}<button class="icon-button home-motion-toggle" type="button" aria-label="${esc(s.homeMotion.pause)}" aria-pressed="false" hidden>${playbackIcon(false)}</button></div>`;
}

export function mountHome() {
    const hero = document.querySelector('.hero');
    const words = [...hero.querySelectorAll('.home-headline__word')];
    const activity = hero.querySelector('.home-activity');
    const activityLink = activity.querySelector('a');
    const toggle = activity.querySelector('button');
    const reports = recentFoundReports();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const events = new AbortController();
    let wordIndex = 0, reportIndex = 0, paused = false, visible = true;
    let wordTimer, activityTimer;

    function showWord(index, animate = false) {
        words[wordIndex].classList.remove('is-current');
        wordIndex = index;
        words[wordIndex].classList.add('is-current');
        if (animate) words[wordIndex].animate([{ opacity: 0, transform: 'translateY(.25em)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 200, easing: 'ease-out' });
    }
    function showReport(index, animate = false) {
        if (!activityLink) return;
        reportIndex = index;
        activityLink.href = `#detail/${encodeURIComponent(reports[index].id)}`;
        activityLink.innerHTML = activityContents(reports[index]);
        if (animate) {
            activityLink.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
            activity.querySelector('.home-activity__dot').animate([{ opacity: .5, transform: 'scale(1)' }, { opacity: 1, transform: 'scale(1.3)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 600 });
        }
    }
    function stop() {
        clearInterval(wordTimer);
        clearInterval(activityTimer);
        hero.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    }
    function updatePlayback() {
        stop();
        const running = !paused && !reduced.matches && visible && !document.hidden;
        hero.classList.toggle('home-motion-still', !running);
        toggle.hidden = reduced.matches;
        toggle.setAttribute('aria-label', paused ? s.homeMotion.resume : s.homeMotion.pause);
        toggle.setAttribute('aria-pressed', String(paused));
        toggle.innerHTML = playbackIcon(paused);
        if (reduced.matches) {
            showWord(0);
            showReport(0);
        }
        if (!running) return;
        wordTimer = setInterval(() => showWord((wordIndex + 1) % words.length, true), 2500);
        if (reports.length > 1 && !activity.matches(':hover') && !activity.contains(document.activeElement))
            activityTimer = setInterval(() => showReport((reportIndex + 1) % reports.length, true), 6000);
    }
    toggle.addEventListener('click', () => { paused = !paused; updatePlayback(); }, { signal: events.signal });
    for (const event of ['mouseenter', 'mouseleave', 'focusin', 'focusout']) activity.addEventListener(event, updatePlayback, { signal: events.signal });
    document.addEventListener('visibilitychange', updatePlayback, { signal: events.signal });
    reduced.addEventListener('change', updatePlayback, { signal: events.signal });
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; updatePlayback(); });
    observer.observe(hero);
    updatePlayback();
    return () => { stop(); observer.disconnect(); events.abort(); };
}
