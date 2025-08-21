// serveur.js - Notre API qui valide les clés

const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');

const app = express();
const PORT = 3000; // Tu peux changer le port si besoin
const DB_FILE = './cles.db';
const TEMPS_GRACE_MINUTES = 5; // Temps en minutes avant qu'une clé puisse être utilisée par une autre IP

// Ouvre la connexion à la base de données
async function ouvrirDB() {
    return open({
        filename: DB_FILE,
        driver: sqlite3.Database
    });
}

// On fait confiance au proxy pour l'IP (utile si hébergé derrière Nginx, Heroku, etc.)
app.set('trust proxy', true); 

// Le point d'entrée de notre API
app.get('/verifier_cle', async (req, res) => {
    const cleUtilisateur = req.query.cle;
    const ipUtilisateur = req.ip;

    if (!cleUtilisateur) {
        return res.status(400).json({ status: 'erreur', message: 'Clé non fournie.' });
    }

    let db;
    try {
        db = await ouvrirDB();
        const cleInfo = await db.get('SELECT * FROM cles WHERE cle_unique = ?', cleUtilisateur);

        // 1. La clé n'existe pas ou est bannie
        if (!cleInfo || !cleInfo.est_active) {
            return res.status(403).json({ status: 'erreur', message: 'Clé invalide ou désactivée.' });
        }
        
        const maintenant = Date.now();

        // 2. C'est la première utilisation ou l'IP est la même
        if (!cleInfo.derniere_ip_utilisee || cleInfo.derniere_ip_utilisee === ipUtilisateur) {
            await db.run('UPDATE cles SET derniere_ip_utilisee = ?, derniere_verification = ? WHERE cle_unique = ?', [ipUtilisateur, maintenant, cleUtilisateur]);
            return res.json({ status: 'ok', message: 'Clé valide.' });
        }

        // 3. L'IP est différente, on vérifie si la clé est active ailleurs
        if (cleInfo.derniere_ip_utilisee !== ipUtilisateur) {
            const tempsEcouleMs = maintenant - cleInfo.derniere_verification;
            const tempsGraceMs = TEMPS_GRACE_MINUTES * 60 * 1000;

            if (tempsEcouleMs < tempsGraceMs) {
                // Quelqu'un d'autre l'utilise activement
                return res.status(409).json({ status: 'erreur', message: 'Cette clé est déjà utilisée sur un autre appareil.' });
            } else {
                // La session précédente a expiré, on transfère l'accès à la nouvelle IP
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

app.listen(PORT, () => {
    console.log(`🚀 Serveur de validation démarré sur http://localhost:${PORT}`);
});