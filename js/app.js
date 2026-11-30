import { escapeHTML, sanitizeUrl } from "./security-utils.js";
import { ref, set, onValue, remove } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
import { translations } from "./i18n.js";
import { 
    db, 
    uploadFileToCloudflareR2, 
    deleteFileFromCloudflareR2,
    loginAdminWithFirebase,
    logoutAdminFromFirebase,
    subscribeToAuthState
} from "./services.js";
import { 
    stopGlobalAudioPreview, 
    toggleAudioPreviewEngine, 
    getActiveAudioElement, 
    getAudioAnalyser, 
    startRadialCanvasVisualizer 
} from "./audio-player.js";
import { 
    subscribeToNotifications, 
    deleteNotificationManually, 
    setCreatorModeInNotifications,
    nextNotification,
    previousNotification,
    getNotificationsCount
} from "./notifications-manager.js";
import { initChartsModule } from "./charts.js";
import { initSkinsModule } from "./skins.js";

// Desactivar la restauración automática de scroll del navegador para esta sesión
if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
}

// Desplazar la ventana al inicio de forma inmediata al cargar la página
window.addEventListener('load', () => {
    window.scrollTo(0, 0);
    // Establecer el estado inicial de navegación
    history.replaceState({ view: 'home' }, '', '');
});

// =========================================================
// 1. DECLARACIÓN DE CONSTANTES Y VARIABLES DE ESTADO GLOBALES
// =========================================================
const genreList = [
    { color: "#bf2726", label: "Rock", file: "Rock.png" },
    { color: "#da6128", label: "Alternative", file: "Alternative.png" },
    { color: "#02fe03", label: "Classical", file: "Classical.png" },
    { color: "#84532f", label: "Country", file: "Country.png" },
    { color: "#8836c7", label: "Dance/EDM", file: "DanceEDM.png" },
    { color: "#2660d2", label: "Hip-Hop", file: "HipHop.png" },
    { color: "#c43d73", label: "Pop", file: "Pop.png" },
    { color: "#019ac4", label: "RnB", file: "RnB.png" }
];

const skinUniversalGenreList = [
    { color: "#c43d73", label: "Pop", file: "Pop.png" },
    { color: "#da6128", label: "Alternative", file: "Alternative.png" },
    { color: "#8836c7", label: "Dance/EDM", file: "DanceEDM.png" },
    { color: "#bf2726", label: "Rock", file: "Rock.png" },
    { color: "#2660d2", label: "Hip-Hop", file: "HipHop.png" },
    { color: "#84532f", label: "Country", file: "Country.png" },
    { color: "#019ac4", label: "RnB", file: "RnB.png" }
];

const staticVisualAssets = {
    genre: {
        "Rock": "Rock.png",
        "Alternative": "Alternative.png",
        "Classical": "Classical.png",
        "Country": "Country.png",
        "Dance/EDM": "DanceEDM.png",
        "Hip-Hop": "HipHop.png",
        "Pop": "Pop.png",
        "RnB": "RnB.png"
    },
    diff: {
        "Normal": "DifficultyLevel.png",
        "Hard": "DifficultyLevel.png",
        "Extreme": "DifficultyExtreme.png"
    },
    edit: {
        "Standard": "Standard.png",
        "Deluxe": "Deluxe.png"
    }
};

let isCreatorMode = false;
let currentLanguage = localStorage.getItem('nexus_lang') || 'es';
let currentViewName = 'home';
let levels = [];
let cosmetics = [];
let globalFooterLinks = { beatclone: '', bscm: '', beatcharts: '', tapwave: '' };
let currentSelectedSkinSubPlatform = 'Beatstar';
let globalVisualAssets = {};
let globalThanksVideos = [];
let brandCustomNamesMap = {};

let activeChartSelectedEditions = {};
let activeChartExplicitStates = {};
let currentActiveDownloadUrl = "";

let activeVideoElement = null;
let pendingDeleteActionCallback = null;
let activeModalBeatstarChart = null;

// Mantener la última notificación activa
let latestActiveNotification = null;
let latestNotifMeta = { totalActive: 0, currentIndex: 0 };

// =========================================================
// 2. FUNCIONES AUXILIARES DE RENDERIZADO PARA BANNER
// =========================================================

function renderNotifGenresBadgesHtml(rawGenre) {
    if (!rawGenre) return `<span class="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded bg-fuchsia-950/40 border border-fuchsia-800/40 text-fuchsia-300 text-[10px] sm:text-[11px] font-black uppercase"><span class="hidden sm:inline">General</span></span>`;
    
    return rawGenre.split(' / ').map(g => {
        const trimmed = g.trim();
        const safeTrimmed = escapeHTML(trimmed);
        const matched = genreList.find(item => item.label.toLowerCase() === trimmed.toLowerCase());
        const color = matched ? matched.color : '#f97316';
        const assetSrc = staticVisualAssets.genre[trimmed] || (matched ? matched.file : null);
        
        const graphicElement = assetSrc 
            ? `<span class="dynamic-color-mask w-3.5 h-3.5 sm:w-3.5 sm:h-3.5 shrink-0" style="color: ${color}; -webkit-mask-image: url('${sanitizeUrl(assetSrc)}'); mask-image: url('${sanitizeUrl(assetSrc)}');"></span>`
            : `<span class="w-2.5 h-2.5 sm:w-2.5 sm:h-2.5 rounded-full inline-block shrink-0" style="background-color: ${color}"></span>`;

        return `
            <div class="inline-flex items-center justify-center gap-1.5 p-1 sm:px-2.5 sm:py-1 rounded border text-[10px] sm:text-[11px] font-black uppercase tracking-wider" style="color:${color}; border-color:${color}50; background:${color}15" title="${safeTrimmed}">
                ${graphicElement}
                <span class="hidden sm:inline">${safeTrimmed}</span>
            </div>
        `;
    }).join(' ');
}

function getSingleDiffTagHtml(diffVal, isEn = false) {
    let color = '#71717a';
    let label = diffVal || 'Normal';

    if (diffVal === 'Hard') {
        color = '#f97316';
        label = isEn ? 'Hard' : 'Difícil';
    } else if (diffVal === 'Extreme') {
        color = '#ef4444';
        label = isEn ? 'Extreme' : 'Extremo';
    } else if (diffVal === 'Normal') {
        label = isEn ? 'Normal' : 'Normal';
    }

    const assetSrc = staticVisualAssets.diff[diffVal] || 'DifficultyLevel.png';
    const graphicMarkup = `<span class="dynamic-color-mask w-3.5 h-3.5 sm:w-3.5 sm:h-3.5 shrink-0" style="color: ${color}; -webkit-mask-image: url('${assetSrc}'); mask-image: url('${assetSrc}');"></span>`;

    return `
        <div class="inline-flex items-center justify-center gap-1.5 p-1 sm:px-2.5 sm:py-1 rounded border text-[10px] sm:text-[11px] font-black uppercase tracking-wider" style="color:${color}; border-color:${color}50; background:${color}15" title="${label}">
            ${graphicMarkup}
            <span class="hidden sm:inline">${label}</span>
        </div>
    `;
}

function renderNotifDiffTagHtml(diffVal, editionVal, diffDeluxeVal, isEn = false) {
    const isDual = editionVal === 'Both' || editionVal === 'Standard + Deluxe';

    if (isDual) {
        const stdDiff = diffVal || 'Normal';
        const dlxDiff = diffDeluxeVal || diffVal || 'Hard';

        if (stdDiff === dlxDiff) {
            return getSingleDiffTagHtml(stdDiff, isEn);
        }

        return `
            <div class="inline-flex items-center justify-end gap-1 sm:gap-1.5 flex-wrap">
                ${getSingleDiffTagHtml(stdDiff, isEn)}
                ${getSingleDiffTagHtml(dlxDiff, isEn)}
            </div>
        `;
    }

    const currentDiff = (editionVal === 'Deluxe') ? (diffDeluxeVal || diffVal || 'Hard') : (diffVal || 'Normal');
    return getSingleDiffTagHtml(currentDiff, isEn);
}

function renderNotifEditionTagHtml(editionVal) {
    if (editionVal === 'Both' || editionVal === 'Standard + Deluxe') {
        const stdAsset = staticVisualAssets.edit["Standard"];
        const dlxAsset = staticVisualAssets.edit["Deluxe"];

        const stdMarkup = `<span class="dynamic-color-mask w-3.5 h-3.5 sm:w-3.5 sm:h-3.5 shrink-0" style="color: #71717a; -webkit-mask-image: url('${stdAsset}'); mask-image: url('${stdAsset}');"></span>`;
        const dlxMarkup = `<span class="dynamic-color-mask w-3.5 h-3.5 sm:w-3.5 sm:h-3.5 shrink-0" style="color: #facc15; -webkit-mask-image: url('${dlxAsset}'); mask-image: url('${dlxAsset}');"></span>`;

        return `
            <div class="inline-flex items-center justify-end gap-1 sm:gap-1.5 flex-wrap">
                <div class="inline-flex items-center justify-center gap-1.5 p-1 sm:px-2.5 sm:py-1 rounded border text-[10px] sm:text-[11px] font-black uppercase tracking-wider" style="color:#71717a; border-color:#71717a50; background:#71717a15" title="Standard">
                    ${stdMarkup}
                    <span class="hidden sm:inline">Standard</span>
                </div>
                <div class="inline-flex items-center justify-center gap-1.5 p-1 sm:px-2.5 sm:py-1 rounded border text-[10px] sm:text-[11px] font-black uppercase tracking-wider glow-gold" style="color:#facc15; border-color:#facc1550; background:#facc1515" title="Deluxe">
                    ${dlxMarkup}
                    <span class="hidden sm:inline">Deluxe</span>
                </div>
            </div>
        `;
    }

    const isDeluxe = editionVal === 'Deluxe';
    const color = isDeluxe ? '#facc15' : '#71717a';
    const label = editionVal || 'Standard';
    const glowClass = isDeluxe ? 'glow-gold' : '';

    const assetSrc = staticVisualAssets.edit[editionVal] || (isDeluxe ? "Deluxe.png" : "Standard.png");
    const graphicMarkup = `<span class="dynamic-color-mask w-3.5 h-3.5 sm:w-3.5 sm:h-3.5 shrink-0" style="color: ${color}; -webkit-mask-image: url('${assetSrc}'); mask-image: url('${assetSrc}');"></span>`;

    return `
        <div class="inline-flex items-center justify-center gap-1.5 p-1 sm:px-2.5 sm:py-1 rounded border text-[10px] sm:text-[11px] font-black uppercase tracking-wider ${glowClass}" style="color:${color}; border-color:${color}50; background:${color}15" title="${label}">
            ${graphicMarkup}
            <span class="hidden sm:inline">${label}</span>
        </div>
    `;
}

const SEVEN_DAYS_IN_MS = 7 * 24 * 60 * 60 * 1000;

function drawNotificationBanner(activeNotif, meta = latestNotifMeta) {
    const banner = document.getElementById('home-notification-banner');
    const content = document.getElementById('notif-banner-content');
    
    if (!banner || !content) return;

    if (!activeNotif) {
        banner.classList.add('hidden');
        return;
    }

    const rawDate = activeNotif.createdAt || activeNotif.timestamp;
    if (rawDate) {
        const notifTime = typeof rawDate === 'number' ? rawDate : new Date(rawDate).getTime();
        const now = Date.now();

        if (!isNaN(notifTime) && (now - notifTime > SEVEN_DAYS_IN_MS)) {
            banner.classList.add('hidden');
            if (activeNotif.id) {
                deleteNotificationManually(activeNotif.id);
            }
            return;
        }
    }

    banner.classList.remove('hidden');

    if (content.innerHTML.trim() !== "") {
        content.classList.remove('anim-notif-enter');
        content.classList.add('anim-notif-leave');
        
        setTimeout(() => {
            updateBannerContent(activeNotif, meta, banner, content);
        }, 300);
        return;
    }

    updateBannerContent(activeNotif, meta, banner, content);
}

function updateBannerContent(activeNotif, meta, banner, content) {
    content.classList.remove('anim-notif-leave');
    content.classList.add('anim-notif-enter');

    content.classList.remove('anim-notif-enter');
    void content.offsetWidth;
    content.classList.add('anim-notif-enter');

    document.getElementById('btn-banner-delete-x')?.remove();
    document.getElementById('notif-progress-container')?.remove();

    if (isCreatorMode) {
        const deleteBtn = document.createElement('button');
        deleteBtn.id = 'btn-banner-delete-x';
        deleteBtn.type = 'button';
        deleteBtn.className = 'absolute top-3 right-3 w-7 h-7 bg-red-950/80 border border-red-800/80 text-red-400 hover:bg-red-900 hover:text-white rounded-full flex items-center justify-center font-black text-xs transition shadow-lg z-30';
        deleteBtn.title = currentLanguage === 'en' ? 'Delete Notification' : 'Eliminar Notificación';
        deleteBtn.innerHTML = `<i class="fa-solid fa-xmark"></i>`;
        
        deleteBtn.addEventListener('click', () => {
            stateForModules.requestUserDeleteConfirmation(() => {
                deleteNotificationManually(activeNotif.category);
            });
        });

        banner.appendChild(deleteBtn);
    }

    if (meta.totalActive > 1) {
        const progressBox = document.createElement('div');
        progressBox.id = 'notif-progress-container';
        progressBox.className = 'absolute bottom-0 left-0 w-full bg-zinc-800/40 h-[2px] overflow-hidden rounded-b-xl pointer-events-none z-10';
        progressBox.innerHTML = `<div id="notif-progress-fill" class="notif-progress-bar"></div>`;
        banner.appendChild(progressBox);
    }

    const isEn = currentLanguage === 'en';
    
    let notifTitle = '';
    if (activeNotif.type === 'new') {
        notifTitle = activeNotif.category === 'chart' 
            ? (isEn ? 'New Chart' : 'Nuevo Chart') 
            : (isEn ? 'New Skin' : 'Nueva Skin');
    } else {
        notifTitle = activeNotif.category === 'chart' 
            ? (isEn ? 'Chart Available' : 'Chart Disponible') 
            : (isEn ? 'Skin Available' : 'Skin Disponible');
    }

    let manualNavMarkup = '';
    const totalNotifs = getNotificationsCount();

    if (isCreatorMode && meta.totalActive > 1) {
        manualNavMarkup = `
            <div class="flex items-center gap-2 mt-2 sm:mt-0 z-20">
                <button id="btn-notif-prev" type="button" class="w-7 h-7 bg-zinc-900 border border-fuchsia-800/60 text-fuchsia-400 hover:bg-fuchsia-950 rounded-lg flex items-center justify-center text-xs transition">
                    <i class="fa-solid fa-chevron-left"></i>
                </button>
                <span class="text-[10px] font-black text-zinc-400 uppercase tracking-widest">${meta.currentIndex + 1} / ${totalNotifs}</span>
                <button id="btn-notif-next" type="button" class="w-7 h-7 bg-zinc-900 border border-fuchsia-800/60 text-fuchsia-400 hover:bg-fuchsia-950 rounded-lg flex items-center justify-center text-xs transition">
                    <i class="fa-solid fa-chevron-right"></i>
                </button>
            </div>
        `;
    }

    if (activeNotif.category === 'chart') {
        const matchedLevel = levels.find(l => 
            l.song?.toLowerCase() === activeNotif.song?.toLowerCase() && 
            l.artist?.toLowerCase() === activeNotif.artist?.toLowerCase()
        );

        const finalDiff = activeNotif.diff || (matchedLevel ? matchedLevel.diff : 'Normal');
        const finalDiffDeluxe = activeNotif.diffDeluxe || (matchedLevel ? matchedLevel.diffDeluxe : null) || finalDiff;
        const finalEdition = activeNotif.edition || (matchedLevel ? (matchedLevel.hasBothEditions ? 'Both' : matchedLevel.edition) : 'Standard');

        content.innerHTML = `
            <div class="flex flex-row items-center justify-between gap-2 sm:gap-4 w-full pr-6 sm:pr-8">
                <div class="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                    <img src="${sanitizeUrl(activeNotif.artOrIcon)}" class="w-14 h-14 sm:w-20 sm:h-20 rounded-xl object-cover border border-white shadow-lg shrink-0">
                    <div class="min-w-0 flex-1">
                        <span class="text-[10px] sm:text-xs font-black uppercase tracking-widest text-orange-400 block mb-0.5">${notifTitle}</span>
                        <h3 class="text-xs sm:text-base font-black text-white leading-snug tracking-wide whitespace-normal break-words">${escapeHTML(activeNotif.song)}</h3>
                        <p class="text-[11px] sm:text-sm text-zinc-400 font-bold whitespace-normal break-words">${escapeHTML(activeNotif.artist)}</p>
                    </div>
                </div>

                <div class="flex flex-col items-end gap-1 sm:gap-1.5 shrink-0">
                    <div class="flex items-center justify-end gap-1 sm:gap-1.5 flex-wrap">
                        ${renderNotifGenresBadgesHtml(activeNotif.genre)}
                    </div>
                    <div class="flex items-center justify-end gap-1 sm:gap-1.5">
                        ${renderNotifDiffTagHtml(finalDiff, finalEdition, finalDiffDeluxe, isEn)}
                    </div>
                    <div class="flex items-center justify-end gap-1 sm:gap-1.5">
                        ${renderNotifEditionTagHtml(finalEdition)}
                    </div>

                    ${manualNavMarkup}
                </div>
            </div>
        `;
    } else if (activeNotif.category === 'skin') {
        const platformLogo = activeNotif.platform === 'TapWave' ? 'TapWaveWhiteLogo.png' : 'BeatstarWhiteLogo.png';
        content.innerHTML = `
            <div class="flex flex-row items-center justify-between gap-2 sm:gap-4 w-full pr-6 sm:pr-8">
                <div class="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                    <img src="${sanitizeUrl(activeNotif.artOrIcon)}" class="w-14 h-14 sm:w-20 sm:h-20 rounded-xl object-cover border border-white shadow-lg shrink-0">
                    <div class="min-w-0 flex-1">
                        <span class="text-[10px] sm:text-xs font-black uppercase tracking-widest text-fuchsia-400 block mb-0.5">${notifTitle}</span>
                        <h3 class="text-xs sm:text-base font-black text-white leading-snug tracking-wide whitespace-normal break-words">${escapeHTML(activeNotif.skinName)}</h3>
                        <p class="text-[11px] sm:text-sm text-zinc-400 font-bold whitespace-normal break-words">${escapeHTML(activeNotif.artist)}</p>
                    </div>
                </div>

                <div class="flex flex-col items-end gap-1 sm:gap-2 shrink-0 -mr-2 sm:-mr-4">
                    <div class="flex items-center justify-end">
                        <img src="${platformLogo}" alt="${escapeHTML(activeNotif.platform)}" class="h-7 sm:h-14 object-contain">
                    </div>
                    ${manualNavMarkup}
                </div>
            </div>
        `;
    }

    document.getElementById('btn-notif-prev')?.addEventListener('click', () => previousNotification());
    document.getElementById('btn-notif-next')?.addEventListener('click', () => nextNotification());
}

// =========================================================
// 3. INICIALIZACIÓN DE NOTIFICACIONES Y EVENTOS MANUALES
// =========================================================
subscribeToNotifications((activeNotif, meta) => {
    latestActiveNotification = activeNotif;
    latestNotifMeta = meta;
    drawNotificationBanner(activeNotif, meta);
}, isCreatorMode);

document.getElementById('btn-delete-notif-chart')?.addEventListener('click', () => {
    stateForModules.requestUserDeleteConfirmation(() => deleteNotificationManually('chart'));
});
document.getElementById('btn-delete-notif-skin')?.addEventListener('click', () => {
    stateForModules.requestUserDeleteConfirmation(() => deleteNotificationManually('skin'));
});

// =========================================================
// 4. FUNCIONES UTILITARIAS Y DE NAVEGACIÓN
// =========================================================
function sanitizeFirebaseKey(key) {
    return btoa(key).replace(/=/g, '').replace(/\//g, '_').replace(/\+/g, '-');
}

function desanitizeFirebaseKey(safeKey) {
    try {
        let base64 = safeKey.replace(/_/g, '/').replace(/-/g, '+');
        while (base64.length % 4) base64 += '=';
        return atob(base64);
    } catch (e) {
        return safeKey;
    }
}

function showLoadingOverlay() {
    const overlay = document.getElementById('global-loading-overlay');
    const text = document.getElementById('loading-overlay-text');
    if (text && translations[currentLanguage]) text.innerText = translations[currentLanguage].savingChanges || "Por favor espera un momento...";
    if (overlay) overlay.classList.remove('hidden');
}

function hideLoadingOverlay() {
    const overlay = document.getElementById('global-loading-overlay');
    if (overlay) overlay.classList.add('hidden');
}

function closeAllActiveModalsAndMenus() {
    let wasModalOpen = false;
    const modalIds = [
        'beatstar-edition-modal', 'explicit-warning-modal', 'confirm-delete-modal',
        'boogie-auth-modal', 'boogie-exit-modal', 'download-custom-modal', 'thanks-custom-modal', 'tutorial-modal'
    ];

    modalIds.forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) {
            el.classList.add('hidden');
            wasModalOpen = true;
        }
    });

    const dropdownIds = [
        'dropdown-custom-lvl-genre', 'dropdown-custom-lvl-diff',
        'dropdown-custom-lvl-edition', 'dropdown-custom-skin-genre'
    ];

    dropdownIds.forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) {
            el.classList.add('hidden');
            wasModalOpen = true;
        }
    });

    const activeAudio = getActiveAudioElement();
    if (!activeAudio || activeAudio.paused) {
        document.querySelectorAll('.target-art-outer-container').forEach(box => box.classList.remove('art-circle-shape'));
    }

    const thanksVideo = document.getElementById('download-thanks-video');
    if (thanksVideo) {
        thanksVideo.pause();
        thanksVideo.src = "";
    }

    return wasModalOpen;
}

// Interceptar el botón "Atrás" del navegador y gestos de móvil
window.addEventListener('popstate', (event) => {

    // 0. Si hay un video preview expandido, cerrarlo primero
    const expandedWrapper = document.querySelector('.custom-native-video-wrapper.is-fullscreen-preview');
    if (expandedWrapper && typeof expandedWrapper._closePreview === 'function') {
        expandedWrapper._closePreview();
        return;
    }

    // 1. Si hay algún modal o desplegable abierto, cerrarlo primero
    const closedAnyModal = closeAllActiveModalsAndMenus();
    if (closedAnyModal) {
        return;
    }

    // 2. Si no había modales abiertos, navegar a la vista previa del historial (si existe)
    if (event.state && event.state.view) {
        navigateTo(event.state.view, false);
    } else {
        // En caso de regresar al estado inicial/Home
        navigateTo('home', false);
    }
});

function stopAllMedia() {
    stopGlobalAudioPreview();

    document.querySelectorAll('video').forEach(video => {
        video.pause();
        video.currentTime = 0;
    });

    document.querySelectorAll('.custom-native-video-wrapper').forEach(wrapper => {
        const iconEl = wrapper.querySelector('.video-play-icon');
        const controlsOverlay = wrapper.querySelector('.video-controls-overlay');
        const loaderEl = wrapper.querySelector('.video-loading-overlay');

        if (iconEl) iconEl.className = 'fa-solid fa-play text-white text-xl drop-shadow-lg video-play-icon';
        if (controlsOverlay) controlsOverlay.classList.remove('opacity-0', 'hidden');
        if (loaderEl) loaderEl.classList.add('hidden');
    });

    activeVideoElement = null;
}

function navigateTo(view, pushState = true) {
    stopAllMedia();
    closeAllActiveModalsAndMenus();
    currentViewName = view;
    ['home', 'levels', 'cosmetics'].forEach(v => document.getElementById(`view-${v}`)?.classList.add('hidden'));
    document.getElementById(`view-${view}`)?.classList.remove('hidden');

    const shortcuts = document.getElementById('nav-shortcuts');
    const sep = document.getElementById('nav-[#nav-separator]');
    const footerBoogieBox = document.getElementById('footer-boogie-admin-box');

    if (view === 'home') {
        shortcuts?.classList.add('hidden');
        sep?.classList.add('hidden');
        
        if (footerBoogieBox) {
            footerBoogieBox.classList.remove('hidden');
            footerBoogieBox.classList.add('hidden', 'md:flex');
        }
    } else {
        shortcuts?.classList.remove('hidden');
        shortcuts?.classList.add('flex');
        sep?.classList.remove('hidden');
        if (footerBoogieBox) {
            footerBoogieBox.classList.add('hidden');
            footerBoogieBox.classList.remove('md:flex');
        }
        checkFirstTimeTutorial();
    }

    if (view === 'cosmetics') resetCosmeticsSubmenuWorkspace();
    if (pushState) history.pushState({ view: view }, '', '');

    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

function resetCosmeticsSubmenuWorkspace() {
    stopAllMedia();
    document.getElementById('cosmetics-submenu').classList.remove('hidden');
    document.getElementById('cosmetics-submenu').classList.add('flex');
    document.getElementById('cosmetics-active-workspace').classList.remove('flex');
    document.getElementById('cosmetics-active-workspace').classList.add('hidden');
}

function openCosmeticsSubmenuPlatform(platform) {
    stopAllMedia();
    currentSelectedSkinSubPlatform = platform;
    document.getElementById('cosmetics-submenu').classList.remove('flex');
    document.getElementById('cosmetics-submenu').classList.add('hidden');
    document.getElementById('cosmetics-active-workspace').classList.remove('hidden');
    document.getElementById('cosmetics-active-workspace').classList.add('flex');

    document.getElementById('container-workspace-beatstar').classList.toggle('hidden', platform !== 'Beatstar');
    document.getElementById('container-workspace-beatstar').classList.toggle('flex', platform === 'Beatstar');
    document.getElementById('container-workspace-tapwave').classList.toggle('hidden', platform !== 'TapWave');
    document.getElementById('container-workspace-tapwave').classList.toggle('flex', platform === 'TapWave');

    applyRoleUIVisibility();
}

function formatStringToDMY(rawDate) {
    if (!rawDate || rawDate.trim() === "") return translations[currentLanguage].textComingSoon;
    if (rawDate.includes('/')) return rawDate;
    const parts = rawDate.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return rawDate;
}

function renderVideoPlayerMarkup(videoUrl, isSkin = false) {
    if (!videoUrl || videoUrl.trim() === "") return '[No Preview]';
    const containerClass = isSkin
        ? "w-36 h-60 sm:w-36 sm:h-64 mx-auto border border-fuchsia-950/40 rounded-xl bg-black overflow-hidden shadow-2xl shrink-0 relative cursor-pointer group"
        : "w-full aspect-video max-w-[280px] sm:max-w-[280px] mx-auto border border-fuchsia-950/40 rounded-xl bg-black overflow-hidden shadow-2xl shrink-0 relative cursor-pointer group";

    return `
        <div class="${containerClass} custom-native-video-wrapper">
            <video class="w-full h-full object-cover pointer-events-none" playsinline preload="metadata" disablePictureInPicture>
                <source src="${videoUrl}" type="video/mp4">
            </video>
            <div class="video-loading-overlay hidden absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 z-10">
                <i class="fa-solid fa-circle-notch animate-spin text-fuchsia-400 text-2xl"></i>
            </div>
            <div class="video-controls-overlay absolute inset-0 bg-black/30 flex items-center justify-center transition-opacity z-20">
                <i class="fa-solid fa-play text-white text-xl drop-shadow-lg video-play-icon"></i>
            </div>
        </div>
    `;
}

function setupNativeVideoBehavior(vidWrapper) {
    if (!vidWrapper) return;
    const videoEl = vidWrapper.querySelector('video');
    const iconEl = vidWrapper.querySelector('.video-play-icon');
    const loaderEl = vidWrapper.querySelector('.video-loading-overlay');
    const controlsOverlay = vidWrapper.querySelector('.video-controls-overlay');

    if (!videoEl) return;

    const isElementFullscreen = () => {
        const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
        return fsEl === vidWrapper || fsEl === videoEl;
    };

    const resetPreviewToThumbnail = () => {
        videoEl.pause();
        videoEl.currentTime = 0;
        videoEl.controls = false;
        videoEl.classList.add('pointer-events-none');
        videoEl.classList.remove('object-contain');
        videoEl.classList.add('object-cover');
        vidWrapper.classList.remove('is-fullscreen-preview');
        document.documentElement.classList.remove('fullscreen-active');
        if (iconEl) iconEl.className = 'fa-solid fa-play text-white text-xl drop-shadow-lg video-play-icon';
        controlsOverlay?.classList.remove('hidden', 'opacity-0');
        loaderEl?.classList.add('hidden');
        if (activeVideoElement === videoEl) activeVideoElement = null;
    };

    videoEl.addEventListener('waiting', () => loaderEl?.classList.remove('hidden'));
    videoEl.addEventListener('canplaythrough', () => loaderEl?.classList.add('hidden'));
    videoEl.addEventListener('playing', () => {
        loaderEl?.classList.add('hidden');
        controlsOverlay?.classList.add('hidden');
    });

    const handleFullscreenExit = () => {
        if (!isElementFullscreen()) {
            resetPreviewToThumbnail();
        }
    };

    vidWrapper.addEventListener('fullscreenchange', handleFullscreenExit);
    vidWrapper.addEventListener('webkitfullscreenchange', handleFullscreenExit);
    videoEl.addEventListener('fullscreenchange', handleFullscreenExit);
    videoEl.addEventListener('webkitfullscreenchange', handleFullscreenExit);

    videoEl.addEventListener('webkitendfullscreen', () => {
        resetPreviewToThumbnail();
    });

    videoEl.addEventListener('ended', () => {
        if (!isElementFullscreen()) {
            resetPreviewToThumbnail();
        }
    });

    vidWrapper.addEventListener('click', (e) => {
        if (isElementFullscreen()) return;

        e.stopPropagation();
        stopGlobalAudioPreview();

        document.querySelectorAll('video').forEach(otherVid => {
            if (otherVid !== videoEl) {
                otherVid.pause();
                otherVid.currentTime = 0;
                otherVid.controls = false;
                otherVid.classList.add('pointer-events-none');
                otherVid.classList.remove('object-contain');
                otherVid.classList.add('object-cover');
            }
        });

        document.querySelectorAll('.custom-native-video-wrapper').forEach(wrapper => {
            if (wrapper !== vidWrapper) {
                wrapper.classList.remove('is-fullscreen-preview');
                const otherIcon = wrapper.querySelector('.video-play-icon');
                const otherControls = wrapper.querySelector('.video-controls-overlay');
                const otherLoader = wrapper.querySelector('.video-loading-overlay');

                if (otherIcon) otherIcon.className = 'fa-solid fa-play text-white text-xl drop-shadow-lg video-play-icon';
                if (otherControls) otherControls.classList.remove('opacity-0', 'hidden');
                if (otherLoader) otherLoader.classList.add('hidden');
            }
        });

        activeVideoElement = videoEl;
        videoEl.controls = true;
        videoEl.classList.remove('pointer-events-none', 'object-cover');
        videoEl.classList.add('object-contain');
        vidWrapper.classList.add('is-fullscreen-preview');
        document.documentElement.classList.add('fullscreen-active');

        if (loaderEl && videoEl.readyState < 4) loaderEl.classList.remove('hidden');

        videoEl.play().then(() => {
            controlsOverlay?.classList.add('hidden');

            if (vidWrapper.requestFullscreen) {
                vidWrapper.requestFullscreen().catch(() => {});
            } else if (vidWrapper.webkitRequestFullscreen) {
                vidWrapper.webkitRequestFullscreen();
            } else if (videoEl.webkitEnterFullscreen) {
                videoEl.webkitEnterFullscreen();
            }
        }).catch(() => {
            resetPreviewToThumbnail();
        });
    });
}

function triggerDownloadAlert(url) {
    currentActiveDownloadUrl = url;
    document.getElementById('download-modal-msg').innerText = translations[currentLanguage].beatcloneNotice;
    const thanksVideo = document.getElementById('download-thanks-video');
    if (thanksVideo) {
        thanksVideo.pause();
        thanksVideo.src = "";
    }
    document.getElementById('thanks-custom-modal')?.classList.add('hidden');
    document.getElementById('download-custom-modal')?.classList.remove('hidden');

    // Registrar estado en el historial para permitir cerrar con botón "atrás"
    history.pushState({ modalOpen: true, modalId: 'download-custom-modal' }, '', '');

}

function openBeatstarEditionSelectionModal(lvl) {
    activeModalBeatstarChart = lvl;

    const modal = document.getElementById('beatstar-edition-modal');
    if (!modal) return;

    const imgEl = document.getElementById('modal-edition-art-img');
    const titleEl = document.getElementById('modal-edition-song-title');
    const artistEl = document.getElementById('modal-edition-artist-title');
    const badgeStd = document.getElementById('modal-edition-standard-badge');
    const badgeDlx = document.getElementById('modal-edition-deluxe-badge');
    const checkStd = document.getElementById('modal-check-standard');
    const checkDlx = document.getElementById('modal-check-deluxe');
    const modalArtContainer = document.getElementById('modal-edition-art-container');

    if (imgEl) imgEl.src = lvl.art || 'free_song_Image.png';
    if (titleEl) titleEl.innerText = lvl.song || '';
    if (artistEl) artistEl.innerText = lvl.artist || '';

    const stdDiffContainer = document.getElementById('modal-opt-standard-diff-tag');
    const dlxDiffContainer = document.getElementById('modal-opt-deluxe-diff-tag');

    if (stdDiffContainer) {
        const stdDiffVal = lvl.diff || 'Normal';
        stdDiffContainer.innerHTML = chartsModule.renderDifficultyTagMarkup(stdDiffVal);
    }

    if (dlxDiffContainer) {
        const dlxDiffVal = lvl.diffDeluxe || 'Extreme';
        dlxDiffContainer.innerHTML = chartsModule.renderDifficultyTagMarkup(dlxDiffVal);
    }

    const currentSelected = activeChartSelectedEditions[lvl.id] || 'Standard';

    if (modalArtContainer) {
        modalArtContainer.classList.remove('border-4', 'border-fuchsia-500');
        if (currentSelected === 'Deluxe') {
            modalArtContainer.classList.remove('border-edition-standard');
            modalArtContainer.classList.add('border-edition-deluxe');
        } else {
            modalArtContainer.classList.remove('border-edition-deluxe');
            modalArtContainer.classList.add('border-edition-standard');
        }
    }

    if (currentSelected === 'Deluxe') {
        badgeDlx?.classList.remove('hidden');
        badgeStd?.classList.add('hidden');
        checkDlx?.classList.remove('opacity-0');
        checkStd?.classList.add('opacity-0');
    } else {
        badgeStd?.classList.remove('hidden');
        badgeDlx?.classList.add('hidden');
        checkStd?.classList.remove('opacity-0');
        checkDlx?.classList.add('opacity-0');
    }

    modal.classList.remove('hidden');
    history.pushState({ modalOpen: true, modalId: 'beatstar-edition-modal' }, '', '');
}

function resetBoogieAuthModal() {
    document.getElementById('boogie-auth-modal')?.classList.add('hidden');
    const errorMsgEl = document.getElementById('boogie-auth-error-msg');
    if (errorMsgEl) {
        errorMsgEl.style.display = 'none';
        errorMsgEl.innerText = '';
    }
    ['boogieCredEmail', 'boogieCredPass'].forEach(id => {
        const input = document.getElementById(id);
        if (input) input.value = '';
    });
}

// =========================================================
// 5. INICIALIZACIÓN DE MÓDULOS DE VISTA
// =========================================================
const stateForModules = {
    genreList,
    skinUniversalGenreList,
    staticVisualAssets,
    getLevels: () => levels,
    getCosmetics: () => cosmetics,
    getCurrentLanguage: () => currentLanguage,
    getIsCreatorMode: () => isCreatorMode,
    getActiveChartSelectedEditions: () => activeChartSelectedEditions,
    getActiveChartExplicitStates: () => activeChartExplicitStates,
    getCurrentSelectedSkinSubPlatform: () => currentSelectedSkinSubPlatform,
    getBrandCustomNamesMap: () => brandCustomNamesMap,
    getActiveAudioElement,
    getAudioAnalyser,
    startRadialCanvasVisualizer,
    showLoadingOverlay,
    hideLoadingOverlay,
    stopAllMedia,
    triggerDownloadAlert,
    openBeatstarEditionSelectionModal,
    formatStringToDMY,
    renderVideoPlayerMarkup,
    setupNativeVideoBehavior,
    requestUserDeleteConfirmation: (cb) => {
        pendingDeleteActionCallback = cb;
        document.getElementById('confirm-delete-modal')?.classList.remove('hidden');
    }
};

const chartsModule = initChartsModule(stateForModules);
const skinsModule = initSkinsModule(stateForModules);

function applyRoleUIVisibility() {
    ['level-form-container', 'cosmetic-form-container', 'footer-links-management-box', 'thanks-videos-panel-box'].forEach(id => {
        document.getElementById(id)?.classList.toggle('hidden', !isCreatorMode);
    });
    document.querySelectorAll('.creator-action-header').forEach(el => el.classList.toggle('hidden', !isCreatorMode));

    const lvlGrid = document.getElementById('levels-layout-grid');
    const cosGrid = document.getElementById('cosmetics-active-workspace');

    if (isCreatorMode) {
        lvlGrid?.classList.replace('flex-col', 'xl:flex-row');
        cosGrid?.classList.replace('flex-col', 'xl:flex-row');
    } else {
        lvlGrid?.classList.replace('xl:flex-row', 'flex-col');
        lvlGrid?.classList.add('flex-col');
        cosGrid?.classList.replace('xl:flex-row', 'flex-col');
        cosGrid?.classList.add('flex-col');
    }

    setCreatorModeInNotifications(isCreatorMode);
    if (latestActiveNotification) {
        drawNotificationBanner(latestActiveNotification);
    }

    chartsModule.renderLevelsTable();
    skinsModule.renderCosmeticsTables();
}

function updateCMSHeaderIcons() {
    const iconStdBox = document.getElementById('cms-icon-standard');
    const iconDlxBox = document.getElementById('cms-icon-deluxe');
    const stdAsset = staticVisualAssets.edit["Standard"];
    const dlxAsset = staticVisualAssets.edit["Deluxe"];

    if (iconStdBox) {
        iconStdBox.innerHTML = `<span class="dynamic-color-mask w-3.5 h-3.5 align-middle" style="color: #71717a; -webkit-mask-image: url('${stdAsset}'); mask-image: url('${stdAsset}');"></span>`;
    }
    if (iconDlxBox) {
        iconDlxBox.innerHTML = `<span class="dynamic-color-mask w-3.5 h-3.5 align-middle" style="color: #facc15; -webkit-mask-image: url('${dlxAsset}'); mask-image: url('${dlxAsset}');"></span>`;
    }
}

function updateDashboardCounts() {
    if (document.getElementById('home-levels-count')) document.getElementById('home-levels-count').innerText = levels.length;
    if (document.getElementById('home-cosmetics-count')) document.getElementById('home-cosmetics-count').innerText = cosmetics.length;
}

function syncFooterLinks() {
    const aB = document.getElementById('footer-link-beatclone'); if (aB) aB.href = globalFooterLinks.beatclone || '#';
    const aS = document.getElementById('footer-link-bscm'); if (aS) aS.href = globalFooterLinks.bscm || '#';
    const aC = document.getElementById('footer-link-beatcharts'); if (aC) aC.href = globalFooterLinks.beatcharts || '#';

    const modalBeatcloneBtn = document.getElementById('download-modal-btn-beatclone');
    if (modalBeatcloneBtn) {
        modalBeatcloneBtn.href = globalFooterLinks.beatclone && globalFooterLinks.beatclone.trim() !== "" 
            ? globalFooterLinks.beatclone.trim() 
            : '#';
    }

    const tapNoticeBox = document.getElementById('tapwave-discord-notice-box');
    const tapJoinBtn = document.getElementById('btn-join-tapwave-discord');
    if (tapNoticeBox && tapJoinBtn) {
        if (globalFooterLinks.tapwave && globalFooterLinks.tapwave.trim() !== "") {
            tapJoinBtn.href = globalFooterLinks.tapwave.trim();
            tapNoticeBox.classList.remove('hidden');
            tapNoticeBox.classList.add('flex');
        } else {
            tapNoticeBox.classList.add('hidden');
            tapNoticeBox.classList.remove('flex');
        }
    }
}

function updateCustomDropdownButtonUI(btnId, labelId, val, categoryType) {
    const btn = document.getElementById(btnId);
    const label = document.getElementById(labelId);
    if (!btn || !label) return;

    if (!val || val === "") {
        label.innerHTML = `<span>${translations[currentLanguage].filterAll}</span>`;
        btn.style.backgroundColor = '#05020a';
        btn.style.borderColor = '#48064d';
        btn.style.color = '#d4d4d8';
        return;
    }

    if (categoryType === 'genre') {
        const matched = genreList.find(g => g.label.toLowerCase() === val.toLowerCase());
        const color = matched ? matched.color : '#f97316';
        const imgAsset = staticVisualAssets.genre[val] || (matched ? matched.file : 'Pop.png');
        const graphicEl = `<span class="dynamic-color-mask w-3.5 h-3.5 shrink-0" style="color: ${color}; -webkit-mask-image: url('${imgAsset}'); mask-image: url('${imgAsset}');"></span>`;

        label.innerHTML = `${graphicEl} <span class="truncate">${val}</span>`;
        btn.style.backgroundColor = `${color}20`;
        btn.style.borderColor = color;
        btn.style.color = color;
    } else if (categoryType === 'diff') {
        let color = '#71717a';
        let displayLabel = translations[currentLanguage].diffNormal;
        if (val === 'Hard') { color = '#f97316'; displayLabel = translations[currentLanguage].diffHard; }
        if (val === 'Extreme') { color = '#ef4444'; displayLabel = translations[currentLanguage].diffExtreme; }

        const imgAsset = staticVisualAssets.diff[val] || 'DifficultyLevel.png';
        const graphicEl = `<span class="dynamic-color-mask w-3.5 h-3.5 shrink-0" style="color: ${color}; -webkit-mask-image: url('${imgAsset}'); mask-image: url('${imgAsset}');"></span>`;

        label.innerHTML = `${graphicEl} <span class="truncate">${displayLabel}</span>`;
        btn.style.backgroundColor = `${color}20`;
        btn.style.borderColor = color;
        btn.style.color = color;
    } else if (categoryType === 'edition') {
        let color = (val === 'Deluxe') ? '#facc15' : '#71717a';
        const imgAsset = staticVisualAssets.edit[val] || (val === 'Deluxe' ? 'Deluxe.png' : 'Standard.png');
        const graphicEl = `<span class="dynamic-color-mask w-3.5 h-3.5 shrink-0" style="color: ${color}; -webkit-mask-image: url('${imgAsset}'); mask-image: url('${imgAsset}');"></span>`;

        label.innerHTML = `${graphicEl} <span class="truncate">${val}</span>`;
        btn.style.backgroundColor = `${color}20`;
        btn.style.borderColor = color;
        btn.style.color = color;
    }
}

function buildCustomDropdownMenus() {
    const allTxt = translations[currentLanguage].filterAll;
    
    const dLvlGenre = document.getElementById('dropdown-custom-lvl-genre');
    if (dLvlGenre) {
        dLvlGenre.innerHTML = `<div class="custom-opt-item p-2 hover:bg-fuchsia-950/40 cursor-pointer text-zinc-300 font-extrabold flex items-center gap-2" data-type="lvlGenre" data-value=""><span>${allTxt}</span></div>`;
        genreList.forEach(g => {
            const imgAsset = staticVisualAssets.genre[g.label] || g.file;
            const graphicEl = `<span class="dynamic-color-mask w-3.5 h-3.5 shrink-0" style="color: ${g.color}; -webkit-mask-image: url('${imgAsset}'); mask-image: url('${imgAsset}');"></span>`;

            dLvlGenre.innerHTML += `<div class="custom-opt-item p-2 hover:bg-fuchsia-950/40 cursor-pointer font-extrabold flex items-center gap-2" style="color:${g.color}" data-type="lvlGenre" data-value="${g.label}">${graphicEl} <span>${g.label}</span></div>`;
        });
    }

    const getStaticIconMarkup = (assetPath, color) => {
        return `<span class="dynamic-color-mask w-3.5 h-3.5 shrink-0 inline-block align-middle" style="color: ${color}; -webkit-mask-image: url('${assetPath}'); mask-image: url('${assetPath}');"></span>`;
    };

    const dLvlDiff = document.getElementById('dropdown-custom-lvl-diff');
    if (dLvlDiff) {
        const iconNormal = getStaticIconMarkup(staticVisualAssets.diff["Normal"], '#71717a');
        const iconHard = getStaticIconMarkup(staticVisualAssets.diff["Hard"], '#f97316');
        const iconExtreme = getStaticIconMarkup(staticVisualAssets.diff["Extreme"], '#ef4444');

        const txtNormal = translations[currentLanguage].diffNormal;
        const txtHard = translations[currentLanguage].diffHard;
        const txtExtreme = translations[currentLanguage].diffExtreme;

        dLvlDiff.innerHTML = `
            <div class="custom-opt-item p-2 hover:bg-fuchsia-950/40 cursor-pointer text-zinc-300 font-extrabold flex items-center gap-2" data-type="lvlDiff" data-value=""><span>${allTxt}</span></div>
            <div class="custom-opt-item p-2 hover:bg-fuchsia-950/40 cursor-pointer text-zinc-400 font-extrabold flex items-center gap-2" data-type="lvlDiff" data-value="Normal">${iconNormal} <span>${txtNormal}</span></div>
            <div class="custom-opt-item p-2 hover:bg-fuchsia-950/40 cursor-pointer text-orange-400 font-extrabold flex items-center gap-2" data-type="lvlDiff" data-value="Hard">${iconHard} <span>${txtHard}</span></div>
            <div class="custom-opt-item p-2 hover:bg-fuchsia-950/40 cursor-pointer text-red-500 font-extrabold flex items-center gap-2" data-type="lvlDiff" data-value="Extreme">${iconExtreme} <span>${txtExtreme}</span></div>
        `;
    }

    const dLvlEdition = document.getElementById('dropdown-custom-lvl-edition');
    if (dLvlEdition) {
        const iconStandard = getStaticIconMarkup(staticVisualAssets.edit["Standard"], '#71717a');
        const iconDeluxe = getStaticIconMarkup(staticVisualAssets.edit["Deluxe"], '#facc15');

        dLvlEdition.innerHTML = `
            <div class="custom-opt-item p-2 hover:bg-fuchsia-950/40 cursor-pointer text-zinc-300 font-extrabold flex items-center gap-2" data-type="lvlEdition" data-value=""><span>${allTxt}</span></div>
            <div class="custom-opt-item p-2 hover:bg-fuchsia-950/40 cursor-pointer text-zinc-400 font-extrabold flex items-center gap-2" data-type="lvlEdition" data-value="Standard">${iconStandard} <span>Standard</span></div>
            <div class="custom-opt-item p-2 hover:bg-fuchsia-950/40 cursor-pointer text-yellow-400 font-extrabold flex items-center gap-2" data-type="lvlEdition" data-value="Deluxe">${iconDeluxe} <span>Deluxe</span></div>
        `;
    }

    const dSkinGenre = document.getElementById('dropdown-custom-skin-genre');
    if (dSkinGenre) {
        dSkinGenre.innerHTML = `<div class="custom-opt-item p-2 hover:bg-fuchsia-950/40 cursor-pointer text-zinc-300 font-extrabold flex items-center gap-2" data-type="skinGenre" data-value=""><span>${allTxt}</span></div>`;
        skinUniversalGenreList.forEach(g => {
            const imgAsset = staticVisualAssets.genre[g.label] || g.file;
            const graphicEl = `<span class="dynamic-color-mask w-3.5 h-3.5 shrink-0" style="color: ${g.color}; -webkit-mask-image: url('${imgAsset}'); mask-image: url('${imgAsset}');"></span>`;

            dSkinGenre.innerHTML += `<div class="custom-opt-item p-2 hover:bg-fuchsia-950/40 cursor-pointer font-extrabold flex items-center gap-2" style="color:${g.color}" data-type="skinGenre" data-value="${g.label}">${graphicEl} <span>${g.label}</span></div>`;
        });
    }

    document.querySelectorAll('.custom-opt-item').forEach(item => {
        item.addEventListener('click', () => {
            const type = item.getAttribute('data-type');
            const val = item.getAttribute('data-value');

            if (type === 'lvlGenre') {
                chartsModule.setLvlGenreFilter(val);
                updateCustomDropdownButtonUI('btn-custom-lvl-genre', 'label-custom-lvl-genre', val, 'genre');
                document.getElementById('dropdown-custom-lvl-genre')?.classList.add('hidden');
                chartsModule.renderLevelsTable();
            } else if (type === 'lvlDiff') {
                chartsModule.setLvlDiffFilter(val);
                updateCustomDropdownButtonUI('btn-custom-lvl-diff', 'label-custom-lvl-diff', val, 'diff');
                document.getElementById('dropdown-custom-lvl-diff')?.classList.add('hidden');
                chartsModule.renderLevelsTable();
            } else if (type === 'lvlEdition') {
                chartsModule.setLvlEditionFilter(val);
                updateCustomDropdownButtonUI('btn-custom-lvl-edition', 'label-custom-lvl-edition', val, 'edition');
                document.getElementById('dropdown-custom-lvl-edition')?.classList.add('hidden');
                chartsModule.renderLevelsTable();
            } else if (type === 'skinGenre') {
                skinsModule.setSkinGenreFilter(val);
                updateCustomDropdownButtonUI('btn-custom-skin-genre', 'label-custom-skin-genre', val, 'genre');
                document.getElementById('dropdown-custom-skin-genre')?.classList.add('hidden');
                skinsModule.renderCosmeticsTables();
            }
        });
    });
}

function applyLanguagePack() {
    document.getElementById('lang-label').innerText = currentLanguage.toUpperCase();
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (translations[currentLanguage][key]) el.innerText = translations[currentLanguage][key];
    });

    document.querySelectorAll('[data-i18n-ph]').forEach(el => {
        const key = el.getAttribute('data-i18n-ph');
        if (translations[currentLanguage][key]) el.placeholder = translations[currentLanguage][key];
    });

    const allTxt = translations[currentLanguage].filterAll;
    const btnLabelsMap = [
        { btn: 'btn-custom-lvl-genre', label: 'label-custom-lvl-genre' },
        { btn: 'btn-custom-lvl-diff', label: 'label-custom-lvl-diff' },
        { btn: 'btn-custom-lvl-edition', label: 'label-custom-lvl-edition' },
        { btn: 'btn-custom-skin-genre', label: 'label-custom-skin-genre' }
    ];

    btnLabelsMap.forEach(item => {
        const labelEl = document.getElementById(item.label);
        const btnEl = document.getElementById(item.btn);
        if (labelEl && btnEl) {
            const currentTxt = labelEl.innerText.trim();
            if (currentTxt === 'Todos' || currentTxt === 'All') {
                labelEl.innerHTML = `<span>${allTxt}</span>`;
            }
        }
    });

    applyRoleUIVisibility();
    buildCustomDropdownMenus();
}

// =========================================================
// 6. SUSCRIPCIONES A BASE DE DATOS FIREBASE
// =========================================================
try {
    showLoadingOverlay();

    onValue(ref(db, 'levels'), (snap) => {
        levels = snap.val() ? Object.values(snap.val()) : [];
        chartsModule.renderLevelsTable();
        updateDashboardCounts();
        
        if (latestActiveNotification) {
            drawNotificationBanner(latestActiveNotification);
        }
        hideLoadingOverlay();
    });
    onValue(ref(db, 'cosmetics'), (snap) => {
        cosmetics = snap.val() ? Object.values(snap.val()) : [];
        skinsModule.renderCosmeticsTables();
        updateDashboardCounts();
        skinsModule.populateExistingBrandsDropdown();
        hideLoadingOverlay();
    });
    onValue(ref(db, 'brand_custom_names'), (snap) => {
        const rawData = snap.val() || {};
        brandCustomNamesMap = {};
        Object.keys(rawData).forEach(safeKey => {
            const originalUrl = desanitizeFirebaseKey(safeKey);
            brandCustomNamesMap[originalUrl] = rawData[safeKey];
        });
        skinsModule.populateExistingBrandsDropdown();
        skinsModule.renderCosmeticsTables();
    });    
    onValue(ref(db, 'thanks_videos'), (snap) => {
        globalThanksVideos = snap.val() ? Object.values(snap.val()) : [];
    });
    onValue(ref(db, 'footer_links'), (snap) => {
        if (snap.val()) {
            globalFooterLinks = snap.val();
            syncFooterLinks();
        }
    });
    onValue(ref(db, 'last_update_date'), (snap) => {
        if (snap.val()) document.getElementById('dynamic-update-date').innerText = formatStringToDMY(snap.val());
    });
} catch (e) {
    console.error(e);
    hideLoadingOverlay();
}

// =========================================================
// 7. TUTORIAL POP-UP LOGIC & SETUP
// =========================================================
let currentTutStep = 1;

const tutorialSteps = [
    { gif: 'GifWeb1.gif', titleKey: 'tutTitle1', descKey: 'tutDesc1' },
    { gif: 'GifWeb2.gif', titleKey: 'tutTitle2', descKey: 'tutDesc2' },
    { gif: 'GifWeb3.gif', titleKey: 'tutTitle3', descKey: 'tutDesc3' },
    { gif: 'GifWeb4.gif', titleKey: 'tutTitle4', descKey: 'tutDesc4' }
];

function updateTutorialStepUI() {
    const stepData = tutorialSteps[currentTutStep - 1];
    const dict = translations[currentLanguage] || translations.es;
    // Declaración correcta de la variable
    const isEn = currentLanguage === 'en';

    const counterEl = document.getElementById('tut-step-counter');
    const titleEl = document.getElementById('tut-title');
    const descEl = document.getElementById('tut-desc');
    const gifEl = document.getElementById('tut-gif');

    // 1. Contador de pasos traducido
    const stepLabel = isEn ? 'STEP' : 'PASO';
    if (counterEl) counterEl.innerText = `${stepLabel} ${currentTutStep} / 4`;

    if (titleEl) titleEl.innerText = dict[stepData.titleKey] || '';
    if (gifEl) gifEl.src = stepData.gif;

    // 2. Descripción y nota roja en el Paso 3
    if (currentTutStep === 3) {
        const mainDesc = dict[stepData.descKey] || '';
        const noteText = isEn 
            ? 'NOTE: Discretion is advised.' 
            : 'NOTA: Se recomienda discreción.';
        
        if (descEl) {
            descEl.innerHTML = `
                <div class="flex flex-col items-center justify-center gap-1.5 w-full text-center">
                    <span>${mainDesc}</span>
                    <span class="text-red-500 font-extrabold text-xs block mt-1">${noteText}</span>
                </div>
            `;
        }
    } else {
        if (descEl) descEl.innerHTML = dict[stepData.descKey] || '';
    }

    const btnPrev = document.getElementById('btn-tut-prev');
    const btnNext = document.getElementById('btn-tut-next');

    if (btnPrev) {
        if (currentTutStep === 1) {
            btnPrev.classList.add('hidden');
        } else {
            btnPrev.classList.remove('hidden');
            btnPrev.innerText = dict.btnPrev || (isEn ? "Previous" : "Anterior");
        }
    }

    if (btnNext) {
        if (currentTutStep === 4) {
            btnNext.innerText = dict.btnFinish || (isEn ? "Finish" : "Finalizar");
        } else {
            btnNext.innerText = dict.btnNext || (isEn ? "Next" : "Siguiente");
        }
    }
}

export function openTutorialModal() {
    currentTutStep = 1;
    updateTutorialStepUI();
    document.getElementById('tutorial-modal')?.classList.remove('hidden');
    history.pushState({ modalOpen: true, modalId: 'tutorial-modal' }, '', '');
}

function closeTutorialModal() {
    document.getElementById('tutorial-modal')?.classList.add('hidden');
    localStorage.setItem('hasSeenTutorialHandbook', 'true');
}

export function checkFirstTimeTutorial() {
    if (!localStorage.getItem('hasSeenTutorialHandbook')) {
        setTimeout(openTutorialModal, 400);
    }
}

// =========================================================
// 8. LISTENERS DE EVENTOS DOM
// =========================================================
document.addEventListener('DOMContentLoaded', () => {

    document.getElementById('nav-logo')?.addEventListener('click', () => navigateTo('home'));
    document.getElementById('btn-nav-levels')?.addEventListener('click', () => navigateTo('levels'));
    document.getElementById('btn-nav-cosmetics')?.addEventListener('click', () => navigateTo('cosmetics'));
    document.getElementById('card-to-levels')?.addEventListener('click', () => navigateTo('levels'));
    document.getElementById('card-to-cosmetics')?.addEventListener('click', () => navigateTo('cosmetics'));

    document.querySelectorAll('.btn-back-to-home').forEach(btn => {
        btn.addEventListener('click', () => navigateTo('home'));
    });

    document.getElementById('submenu-card-beatstar')?.addEventListener('click', () => openCosmeticsSubmenuPlatform('Beatstar'));
    document.getElementById('submenu-card-tapwave')?.addEventListener('click', () => openCosmeticsSubmenuPlatform('TapWave'));
    document.getElementById('btn-toggle-to-tapwave')?.addEventListener('click', () => openCosmeticsSubmenuPlatform('TapWave'));
    document.getElementById('btn-toggle-to-beatstar')?.addEventListener('click', () => openCosmeticsSubmenuPlatform('Beatstar'));

    document.getElementById('btn-lang-toggle')?.addEventListener('click', () => {
        stopAllMedia();
        currentLanguage = currentLanguage === 'es' ? 'en' : 'es';
        localStorage.setItem('nexus_lang', currentLanguage);
        applyLanguagePack();
    });

    const btnBoogieTrigger = document.getElementById('btn-boogie-admin-trigger');
    btnBoogieTrigger?.addEventListener('click', () => {
        if (isCreatorMode) document.getElementById('boogie-exit-modal')?.classList.remove('hidden');
        else {
            resetBoogieAuthModal();
            document.getElementById('boogie-auth-modal')?.classList.remove('hidden');
        }
    });

    // Detecta automáticamente si tu sesión de administrador está activa
    subscribeToAuthState((user) => {
        isCreatorMode = !!user;
        if (isCreatorMode) {
            btnBoogieTrigger?.classList.add('glow-green');
        } else {
            btnBoogieTrigger?.classList.remove('glow-green');
        }
        applyRoleUIVisibility();
    });

    document.getElementById('btn-confirm-exit-creator')?.addEventListener('click', async () => {
        await logoutAdminFromFirebase();
        document.getElementById('boogie-exit-modal')?.classList.add('hidden');
    });

    document.getElementById('boogie-auth-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const emailVal = document.getElementById('boogieCredEmail').value.trim();
        const passVal = document.getElementById('boogieCredPass').value;
        const errorMsgEl = document.getElementById('boogie-auth-error-msg');

        try {
            showLoadingOverlay();
            await loginAdminWithFirebase(emailVal, passVal);
            resetBoogieAuthModal();
        } catch (err) {
            if (errorMsgEl) {
                errorMsgEl.innerText = translations[currentLanguage].invalidCredentials || "Credenciales incorrectas";
                errorMsgEl.style.display = 'block';
            }
        } finally {
            hideLoadingOverlay();
        }
    });

    document.getElementById('download-modal-btn-close')?.addEventListener('click', () => {
        document.getElementById('download-custom-modal')?.classList.add('hidden');
    });
    
    document.getElementById('thanks-modal-btn-close')?.addEventListener('click', () => {
        stopAllMedia();
        document.getElementById('thanks-custom-modal')?.classList.add('hidden');
    });
    
    document.getElementById('btn-close-boogie-modal')?.addEventListener('click', resetBoogieAuthModal);
    document.getElementById('btn-close-boogie-modal-x')?.addEventListener('click', resetBoogieAuthModal);
    document.getElementById('btn-cancel-exit-creator')?.addEventListener('click', () => document.getElementById('boogie-exit-modal')?.classList.add('hidden'));
    document.getElementById('btn-cancel-delete')?.addEventListener('click', () => document.getElementById('confirm-delete-modal')?.classList.add('hidden'));
    document.getElementById('btn-cancel-explicit')?.addEventListener('click', () => document.getElementById('explicit-warning-modal')?.classList.add('hidden'));
    
    document.getElementById('btn-close-beatstar-modal')?.addEventListener('click', () => {
        const activeAudio = getActiveAudioElement();
        if (activeAudio) activeAudio.loop = true;
        
        document.getElementById('beatstar-edition-modal')?.classList.add('hidden');
        chartsModule.renderLevelsTable();
    });

    document.getElementById('btn-confirm-explicit')?.addEventListener('click', () => {
        stopAllMedia();
        const pendingId = chartsModule.getPendingExplicitActivationChartId();
        if (pendingId) {
            activeChartExplicitStates[pendingId] = true;
            chartsModule.setPendingExplicitActivationChartId(null);
            chartsModule.renderLevelsTable();
        }
        document.getElementById('explicit-warning-modal')?.classList.add('hidden');
    });

    document.getElementById('download-modal-btn-confirm')?.addEventListener('click', () => {
    stopAllMedia();

    if (currentActiveDownloadUrl) {
        // En lugar de window.open, forzamos un elemento <a> asíncrono directo o navegación directa
        const tempLink = document.createElement('a');
        tempLink.href = currentActiveDownloadUrl;
        tempLink.rel = 'noopener noreferrer';
        // Esto le indica al navegador que descargue en la misma pestaña si es posible o inicie el stream de archivo
        tempLink.download = ''; 
        document.body.appendChild(tempLink);
        tempLink.click();
        document.body.removeChild(tempLink);
    }

    document.getElementById('download-custom-modal')?.classList.add('hidden');

    if (globalThanksVideos && globalThanksVideos.length > 0) {
        const randomVid = globalThanksVideos[Math.floor(Math.random() * globalThanksVideos.length)];
        const thanksVid = document.getElementById('download-thanks-video');
        if (thanksVid && randomVid) {
            thanksVid.src = randomVid;
            thanksVid.play().catch(() => {});
            document.getElementById('thanks-custom-modal')?.classList.remove('hidden');
        }
    }
});

    document.getElementById('modal-opt-standard')?.addEventListener('click', () => {
        if (activeModalBeatstarChart) {
            activeChartSelectedEditions[activeModalBeatstarChart.id] = 'Standard';
            
            const modalArtContainer = document.getElementById('modal-edition-art-container');
            if (modalArtContainer) {
                modalArtContainer.classList.remove('border-edition-deluxe');
                modalArtContainer.classList.add('border-edition-standard');
            }

            const activeAudio = getActiveAudioElement();

            if (activeAudio) {

            // Se asigna el color correspondiente a la edición Standard

            activeAudio.dataset.themeColor = "#d946ef"; 
            activeAudio.loop = true;
        }
            
            document.getElementById('beatstar-edition-modal')?.classList.add('hidden');
            chartsModule.renderLevelsTable();
        }
    });

    document.getElementById('modal-opt-deluxe')?.addEventListener('click', () => {
        if (activeModalBeatstarChart) {
            activeChartSelectedEditions[activeModalBeatstarChart.id] = 'Deluxe';
            
            const modalArtContainer = document.getElementById('modal-edition-art-container');
            if (modalArtContainer) {
                modalArtContainer.classList.remove('border-edition-standard');
                modalArtContainer.classList.add('border-edition-deluxe');
            }

            const activeAudio = getActiveAudioElement();

            if (activeAudio) {

            // Se asigna el color correspondiente a la edición Deluxe

            activeAudio.dataset.themeColor = "#facc15"; 
            activeAudio.loop = true;
        }

            document.getElementById('beatstar-edition-modal')?.classList.add('hidden');
            chartsModule.renderLevelsTable();
        }
    });

    document.querySelectorAll('button[id^="btn-picker-"]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const parentSection = btn.parentElement.parentElement;
            const dateInput = parentSection?.querySelector('input[type="date"]');
            
            if (dateInput) {
                if (typeof dateInput.showPicker === 'function') {
                    dateInput.showPicker();
                } else {
                    dateInput.focus();
                    dateInput.click();
                }
            }
        });
    });

    document.getElementById('btn-custom-lvl-genre')?.addEventListener('click', (e) => { e.stopPropagation(); document.getElementById('dropdown-custom-lvl-genre')?.classList.toggle('hidden'); });
    document.getElementById('btn-custom-lvl-diff')?.addEventListener('click', (e) => { e.stopPropagation(); document.getElementById('dropdown-custom-lvl-diff')?.classList.toggle('hidden'); });
    document.getElementById('btn-custom-lvl-edition')?.addEventListener('click', (e) => { e.stopPropagation(); document.getElementById('dropdown-custom-lvl-edition')?.classList.toggle('hidden'); });
    document.getElementById('btn-custom-skin-genre')?.addEventListener('click', (e) => { e.stopPropagation(); document.getElementById('dropdown-custom-skin-genre')?.classList.toggle('hidden'); });

    document.getElementById('btn-clear-lvl-filters')?.addEventListener('click', () => {
    chartsModule.setLvlGenreFilter("");
    chartsModule.setLvlDiffFilter("");
    chartsModule.setLvlEditionFilter("");
    chartsModule.setLvlSearchQuery(""); // Limpiar término de búsqueda
    
    const searchInput = document.getElementById('input-search-lvl');
    if (searchInput) searchInput.value = "";

    updateCustomDropdownButtonUI('btn-custom-lvl-genre', 'label-custom-lvl-genre', "", 'genre');
    updateCustomDropdownButtonUI('btn-custom-lvl-diff', 'label-custom-lvl-diff', "", 'diff');
    updateCustomDropdownButtonUI('btn-custom-lvl-edition', 'label-custom-lvl-edition', "", 'edition');
    
    chartsModule.renderLevelsTable();
});

    // Listener para la barra de búsqueda de Charts
document.getElementById('input-search-lvl')?.addEventListener('input', (e) => {
    chartsModule.setLvlSearchQuery(e.target.value);
    chartsModule.renderLevelsTable();
});

    document.getElementById('btn-clear-skin-filters')?.addEventListener('click', () => {
    skinsModule.setSkinGenreFilter("");
    skinsModule.setSkinSearchQuery(""); // Limpiar término de búsqueda
    
    const searchInput = document.getElementById('input-search-skin');
    if (searchInput) searchInput.value = "";

    // Restablecer estilos visuales de contorno e interior del desplegable de Skins
    updateCustomDropdownButtonUI('btn-custom-skin-genre', 'label-custom-skin-genre', "", 'genre');
    skinsModule.renderCosmeticsTables();
});

// Listener para la barra de búsqueda de Skins
document.getElementById('input-search-skin')?.addEventListener('input', (e) => {
    skinsModule.setSkinSearchQuery(e.target.value);
    skinsModule.renderCosmeticsTables();
});

    document.addEventListener('click', () => {
        ['dropdown-custom-lvl-genre', 'dropdown-custom-lvl-diff', 'dropdown-custom-lvl-edition', 'dropdown-custom-skin-genre'].forEach(id => {
            document.getElementById(id)?.classList.add('hidden');
        });
    });

    document.getElementById('btn-action-delete')?.addEventListener('click', () => {
        if (pendingDeleteActionCallback) pendingDeleteActionCallback();
        pendingDeleteActionCallback = null;
        document.getElementById('confirm-delete-modal')?.classList.add('hidden');
    });

    // Listeners del Tutorial
    document.getElementById('btn-open-tutorial-charts')?.addEventListener('click', openTutorialModal);
    document.getElementById('btn-open-tutorial-skins')?.addEventListener('click', openTutorialModal);
    document.getElementById('btn-close-tutorial')?.addEventListener('click', closeTutorialModal);

    document.getElementById('btn-tut-prev')?.addEventListener('click', () => {
        if (currentTutStep > 1) {
            currentTutStep--;
            updateTutorialStepUI();
        }
    });

    document.getElementById('btn-tut-next')?.addEventListener('click', () => {
        if (currentTutStep < 4) {
            currentTutStep++;
            updateTutorialStepUI();
        } else {
            closeTutorialModal();
        }
    });

    chartsModule.buildGenresSelector();
    skinsModule.buildSkinGenresSelector();
    applyLanguagePack();
});

window.toggleBoogiePassword = function(inputId, btnElement) {
    const input = document.getElementById(inputId);
    const icon = btnElement ? btnElement.querySelector('i') : null;

    if (input) {
        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';

        if (icon) {
            if (isPassword) {
                icon.classList.remove('fa-eye');
                icon.classList.add('fa-eye-slash');
            } else {
                icon.classList.remove('fa-eye-slash');
                icon.classList.add('fa-eye');
            }
        }
    }
};