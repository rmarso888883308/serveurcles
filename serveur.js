// serveur.js - Version avec API d'administration

const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const crypto = require('crypto');

// --- AJOUT : Sécurité de l'API d'administration ---
const ADMIN_SECRET_KEY = 'Lem0ment'; // !! CHANGEZ CECI PAR UN MOT DE PASSE COMPLEXE !!

const app = express();
app.use(express.json()); // AJOUT : Permet au serveur de comprendre le JSON dans les requêtes POST
const PORT = 3000;
const DB_FILE = './cles.db';
const TEMPS_GRACE_MINUTES = 5;

async function ouvrirDB() {
    return open({ filename: DB_FILE, driver: sqlite3.Database });
}
app.set('trust proxy', true);

// --- Route publique pour la validation des clés (inchangée) ---
app.get('/verifier_cle', async (req, res) => {
    // ... (Cette partie reste exactement la même qu'avant)
    const cleUtilisateur = req.query.cle;
    const ipUtilisateur = req.ip;
    if (!cleUtilisateur) return res.status(400).json({ status: 'erreur', message: 'Clé non fournie.' });
    let db;
    try {
        db = await ouvrirDB();
        const cleInfo = await db.get('SELECT * FROM cles WHERE cle_unique = ?', cleUtilisateur);
        if (!cleInfo || !cleInfo.est_active) return res.status(403).json({ status: 'erreur', message: 'Clé invalide ou désactivée.' });
        const maintenant = Date.now();
        if (!cleInfo.derniere_ip_utilisee || cleInfo.derniere_ip_utilisee === ipUtilisateur) {
            await db.run('UPDATE cles SET derniere_ip_utilisee = ?, derniere_verification = ? WHERE cle_unique = ?', [ipUtilisateur, maintenant, cleUtilisateur]);
            return res.json({ status: 'ok', message: 'Clé valide.' });
        }
        if (cleInfo.derniere_ip_utilisee !== ipUtilisateur) {
            const tempsEcouleMs = maintenant - cleInfo.derniere_verification;
            const tempsGraceMs = TEMPS_GRACE_MINUTES * 60 * 1000;
            if (tempsEcouleMs < tempsGraceMs) {
                return res.status(409).json({ status: 'erreur', message: 'Cette clé est déjà utilisée sur un autre appareil.' });
            } else {
                await db.run('UPDATE cles SET derniere_ip_utilisee = ?, derniere_verification = ? WHERE cle_unique = ?', [ipUtilisateur, maintenant, cleUtilisateur]);
                return res.json({ status: 'ok', message: 'Clé valide (session transférée).' });
            }
        }
    } catch (err) {
        console.error("Erreur serveur :", err);
        return res.status(500).json({ status: 'erreur', message: 'Erreur interne du serveur.' });
    } finally {
        if (db) await db.close();
    }
});

// --- AJOUT : Routes d'administration sécurisées ---
// Middleware pour vérifier le mot de passe admin
const checkAdmin = (req, res, next) => {
    const providedKey = req.headers['x-admin-key'];
    if (providedKey === ADMIN_SECRET_KEY) {
        next();
    } else {
        res.status(401).json({ error: 'Accès non autorisé' });
    }
};

// Route pour ajouter une nouvelle clé
app.post('/admin/add', checkAdmin, async (req, res) => {
    const db = await ouvrirDB();
    const nouvelleCle = `PROPULSE-${crypto.randomBytes(4).toString('hex').toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    await db.run('INSERT INTO cles (cle_unique) VALUES (?)', nouvelleCle);
    await db.close();
    res.json({ success: true, key: nouvelleCle });
});

// Route pour lister toutes les clés
app.get('/admin/list', checkAdmin, async (req, res) => {
    const db = await ouvrirDB();
    const cles = await db.all('SELECT *, datetime(derniere_verification / 1000, "unixepoch", "localtime") as derniere_verif_humaine FROM cles');
    await db.close();
    res.json(cles);
});

// Route pour changer le statut d'une clé
app.post('/admin/status', checkAdmin, async (req, res) => {
    const { key, active } = req.body;
    const db = await ouvrirDB();
    const resultat = await db.run('UPDATE cles SET est_active = ? WHERE cle_unique = ?', [active ? 1 : 0, key]);
    await db.close();
    if (resultat.changes > 0) {
        res.json({ success: true, message: `Clé ${key} mise à jour.` });
    } else {
        res.status(404).json({ error: 'Clé non trouvée.' });
    }
});


app.listen(PORT, () => {
    console.log(`🚀 Serveur démarré sur http://localhost:${PORT}`);
});
