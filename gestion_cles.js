// gestion_cles.js - Notre outil pour gérer la base de données des clés

const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const crypto = require('crypto');

const DB_FILE = './cles.db';

// Ouvre la connexion à la base de données
async function ouvrirDB() {
    return open({
        filename: DB_FILE,
        driver: sqlite3.Database
    });
}

// Initialise la base de données et crée la table si elle n'existe pas
async function initialiserDB() {
    const db = await ouvrirDB();
    await db.exec(`
        CREATE TABLE IF NOT EXISTS cles (
            cle_unique TEXT PRIMARY KEY,
            est_active INTEGER NOT NULL DEFAULT 1,
            derniere_ip_utilisee TEXT,
            derniere_verification INTEGER
        )
    `);
    console.log("Base de données prête.");
    await db.close();
}

// Génère une nouvelle clé et l'ajoute à la DB
async function ajouterCle() {
    const db = await ouvrirDB();
    const nouvelleCle = `PROPULSE-${crypto.randomBytes(4).toString('hex').toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    
    try {
        await db.run('INSERT INTO cles (cle_unique) VALUES (?)', nouvelleCle);
        console.log(`✅ Clé ajoutée avec succès : ${nouvelleCle}`);
    } catch (err) {
        console.error("Erreur lors de l'ajout de la clé :", err.message);
    }
    
    await db.close();
}

// Affiche toutes les clés dans la console
async function listerCles() {
    const db = await ouvrirDB();
    const cles = await db.all('SELECT *, datetime(derniere_verification / 1000, "unixepoch", "localtime") as derniere_verif_humaine FROM cles');
    console.table(cles);
    await db.close();
}

// Permet de désactiver (bannir) ou réactiver une clé
async function changerStatutCle(cle, statut) {
    const db = await ouvrirDB();
    const estActive = (statut === 'activer') ? 1 : 0;
    const resultat = await db.run('UPDATE cles SET est_active = ? WHERE cle_unique = ?', [estActive, cle]);

    if (resultat.changes > 0) {
        console.log(`✅ Statut de la clé ${cle} mis à jour.`);
    } else {
        console.log(`❌ Clé ${cle} non trouvée.`);
    }

    await db.close();
}

// Logique pour exécuter les commandes depuis le terminal
const commande = process.argv[2];
const arg1 = process.argv[3];

if (commande === 'init') {
    initialiserDB();
} else if (commande === 'add') {
    ajouterCle();
} else if (commande === 'list') {
    listerCles();
} else if (commande === 'disable' && arg1) {
    changerStatutCle(arg1, 'desactiver');
} else if (commande === 'enable' && arg1) {
    changerStatutCle(arg1, 'activer');
} else {
    console.log(`
Commandes disponibles :
  - init      : Crée et initialise le fichier de base de données.
  - add       : Génère et ajoute une nouvelle clé.
  - list      : Affiche toutes les clés existantes.
  - disable <clé> : Désactive (bannit) une clé.
  - enable <clé>  : Réactive une clé.
    `);
}