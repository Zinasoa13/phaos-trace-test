import { DataSource, DataSourceOptions } from 'typeorm';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Charge les variables d'environnement
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'apps/api/.env') });

export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
  username: process.env.POSTGRES_USER || 'phaos_admin',
  password: process.env.POSTGRES_PASSWORD || 'admin123**',
  database: process.env.POSTGRES_DB || 'phaos_trace_db',

  // Chargement des entités des modules
  entities: [
    path.join(__dirname, '../modules/**/*.entity{.ts,.js}'),
  ],

  migrations: [
    path.join(__dirname, 'migrations', '*{.ts,.js}'),
  ],

  synchronize: false,
  logging: process.env.NODE_ENV === 'development',
};

const AppDataSource = new DataSource(dataSourceOptions);

export default AppDataSource;