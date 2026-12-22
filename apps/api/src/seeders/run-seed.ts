import AppDataSource from '../database/data-source';
import { runInitialSeed } from './initial-data.seeder';

async function main() {
  try {
    console.log('Connexion à la base de données PostgreSQL...');
    await AppDataSource.initialize();

    console.log('Exécution des migrations TypeORM en attente...');
    await AppDataSource.runMigrations();

    await runInitialSeed(AppDataSource);

    await AppDataSource.destroy();
    console.log('Terminé avec succès.');
    process.exit(0);
  } catch (error) {
    console.error("Erreur lors de l'exécution du seed :", error);
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
    process.exit(1);
  }
}

main();
