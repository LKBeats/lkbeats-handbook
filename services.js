import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
import { 
    getAuth, 
    signInWithEmailAndPassword, 
    signOut, 
    onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

// ==================== CONFIGURACIÓN DE CLOUDFLARE R2 (VÍA WORKER SEGURO) ====================
export const R2_PUBLIC_DOMAIN = "https://pub-4fdb8147f49d431e8ee7060936e6e3ee.r2.dev";
const R2_PROXY_WORKER_URL = "https://lkbeats-r2-proxy.mrmonsoon500-a99.workers.dev";

async function getAdminAuthToken() {
    const currentUser = auth.currentUser;
    if (!currentUser) {
        throw new Error("Debes iniciar sesión como administrador para realizar esta acción.");
    }
    return await currentUser.getIdToken(true);
}

export async function uploadFileToCloudflareR2(fileObject, subfolderName) {
    if (!fileObject) return "";

    const rawFileName = fileObject.name.substring(0, fileObject.name.lastIndexOf('.')) || fileObject.name;
    const cleanFileName = rawFileName.replace(/[^a-zA-Z0-9_\-]/g, "_");
    const extension = fileObject.name.split('.').pop();
    
    const cleanSubfolder = subfolderName ? subfolderName.trim().replace(/\/+$|^\/+/g, '') : "";
    const targetPath = cleanSubfolder ? `lkbeats/${cleanSubfolder}` : `lkbeats`;
    const fileKey = `${targetPath}/${cleanFileName}_${Date.now()}.${extension}`;

    try {
        const token = await getAdminAuthToken();

        const response = await fetch(R2_PROXY_WORKER_URL, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${token}`,
                "X-File-Key": encodeURIComponent(fileKey),
                "X-Original-Filename": encodeURIComponent(fileObject.name),
                "X-Content-Type": fileObject.type || "application/octet-stream"
            },
            body: fileObject
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.error || `Error HTTP ${response.status}`);
        }

        return `${R2_PUBLIC_DOMAIN}/${fileKey}`;
    } catch (e) {
        console.error("Error al subir archivo a Cloudflare R2:", e);
        alert("Error al subir el archivo a Cloudflare R2. Revisa la consola.");
        return "";
    }
}

export async function deleteFileFromCloudflareR2(fileUrlOrKey) {
    if (!fileUrlOrKey) return true;

    let fileKey = fileUrlOrKey;
    if (fileUrlOrKey.includes(R2_PUBLIC_DOMAIN)) {
        fileKey = fileUrlOrKey.replace(`${R2_PUBLIC_DOMAIN}/`, '');
    }

    // No intentar borrar assets estáticos locales que no están en R2
    if (!fileKey.startsWith("lkbeats/")) return true;

    try {
        const token = await getAdminAuthToken();

        const response = await fetch(R2_PROXY_WORKER_URL, {
            method: "DELETE",
            headers: {
                "Authorization": `Bearer ${token}`,
                "X-File-Key": encodeURIComponent(fileKey)
            }
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.error || `Error HTTP ${response.status}`);
        }

        console.log("Archivo eliminado con éxito de R2:", fileKey);
        return true;
    } catch (e) {
        console.error("Error al eliminar archivo de Cloudflare R2:", e);
        return false;
    }
}

// ==================== CONFIGURACIÓN DE FIREBASE ====================
export const firebaseConfig = {
    apiKey: "AIzaSyBmYQjQiHBH6pLqKNpjc3gNUsrF0fdYJsU",
    authDomain: "lkbeats-handbook.firebaseapp.com",
    databaseURL: "https://lkbeats-handbook-default-rtdb.firebaseio.com",
    projectId: "lkbeats-handbook",
    storageBucket: "lkbeats-handbook.firebasestorage.app",
    messagingSenderId: "638032680948",
    appId: "1:638032680948:web:66d78be109a16356a80ba1"
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const auth = getAuth(app);

export async function loginAdminWithFirebase(email, password) {
    return await signInWithEmailAndPassword(auth, email, password);
}

export async function logoutAdminFromFirebase() {
    return await signOut(auth);
}

export function subscribeToAuthState(callback) {
    return onAuthStateChanged(auth, callback);
}