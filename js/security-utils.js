export function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Verifica que los enlaces externos usen únicamente protocolos seguros (http/https)
export function sanitizeUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (trimmed === '' || trimmed === '#') return '';
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return escapeHTML(trimmed);
        }
    } catch (_) {
        // Permite rutas relativas internas válidas (ej. "free_song_Image.png")
        if (!trimmed.toLowerCase().startsWith('javascript:') && !trimmed.toLowerCase().startsWith('data:')) {
            return escapeHTML(trimmed);
        }
    }
    return '';
}