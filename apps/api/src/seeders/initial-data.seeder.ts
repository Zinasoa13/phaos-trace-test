import { DataSource } from 'typeorm';
import * as argon2 from 'argon2';
import { RoleName, OrganizationType, AgentType } from '../common/enums';
import { Role } from '../modules/identity/roles/entities/role.entity';
import { Permission } from '../modules/identity/roles/entities/permission.entity';
import { RolePermission } from '../modules/identity/roles/entities/role-permission.entity';
import { Organization } from '../modules/organizations/entities/organization.entity';
import { User } from '../modules/identity/users/entities/user.entity';
import { SubscriptionPlan } from '../modules/subscriptions/entities/subscription-plan.entity';
import { SubscriptionFeature } from '../modules/subscriptions/entities/subscription-feature.entity';
import { PlanFeature } from '../modules/subscriptions/entities/plan-feature.entity';

export async function runInitialSeed(dataSource: DataSource): Promise<void> {
  const queryRunner = dataSource.createQueryRunner();
  await queryRunner.connect();

  console.log('🌱 Démarrage du seed initial PHAOS TRACE...');

  // 1. Les 6 Rôles Métier
  const rolesData = [
    {
      name: RoleName.SUPERADMIN,
      label: 'Super Administrateur',
      description:
        'Administration complète, création des comptes, gestion des organisations, rôles, permissions et abonnements, import/export Excel.',
      isSystem: true,
    },
    {
      name: RoleName.RESPONSABLE_ENTREPRISE,
      label: "Responsable d'Entreprise",
      description:
        'Consultation des produits, scan QR, historique, cartographie et reporting de son entreprise.',
      isSystem: true,
    },
    {
      name: RoleName.RESPONSABLE_PRODUIT,
      label: 'Responsable produit',
      description:
        'Gestion et validation des entrées, sorties et ajustements de stock. Interne PHAOS.',
      isSystem: true,
    },
    {
      name: RoleName.AGENT_TERRAIN,
      label: 'Agent Terrain',
      description:
        'Déclaration des mouvements, scan QR, formulaires et ajout de preuves (photos, GPS, documents).',
      isSystem: true,
    },
    {
      name: RoleName.MINISTERE,
      label: 'Ministère / Régulateur',
      description: 'Cartographie institutionnelle, reporting et KPIs autorisés.',
      isSystem: true,
    },
  ];

  const roleRepo = dataSource.getRepository(Role);
  const createdRoles = new Map<RoleName, Role>();

  for (const r of rolesData) {
    let role = await roleRepo.findOne({ where: { name: r.name } });
    if (!role) {
      role = roleRepo.create(r);
      role = await roleRepo.save(role);
      console.log(`  ✓ Rôle créé : ${r.name}`);
    } else {
      console.log(`  ℹ Rôle existant : ${r.name}`);
    }
    createdRoles.set(r.name, role);
  }

  // 2. Les Permissions
  const permissionsData = [
    // Gestion des utilisateurs et rôles
    { name: 'users:create', resource: 'users', action: 'create', description: 'Créer un utilisateur' },
    { name: 'users:read', resource: 'users', action: 'read', description: 'Consulter les utilisateurs' },
    { name: 'users:update', resource: 'users', action: 'update', description: 'Modifier un utilisateur' },
    { name: 'users:delete', resource: 'users', action: 'delete', description: 'Supprimer un utilisateur' },
    { name: 'roles:read', resource: 'roles', action: 'read', description: 'Consulter les rôles' },
    { name: 'roles:assign', resource: 'roles', action: 'assign', description: 'Assigner des rôles' },

    // Organisations
    { name: 'organizations:create', resource: 'organizations', action: 'create', description: 'Créer une organisation' },
    { name: 'organizations:read', resource: 'organizations', action: 'read', description: 'Consulter les organisations' },
    { name: 'organizations:update', resource: 'organizations', action: 'update', description: 'Modifier une organisation' },
    { name: 'organizations:delete', resource: 'organizations', action: 'delete', description: 'Supprimer une organisation' },

    // Abonnements
    { name: 'subscriptions:manage', resource: 'subscriptions', action: 'manage', description: 'Gérer les abonnements et forfaits' },
    { name: 'subscriptions:read', resource: 'subscriptions', action: 'read', description: 'Consulter les abonnements' },

    // Produits et stocks
    { name: 'products:read', resource: 'products', action: 'read', description: 'Consulter les produits' },
    { name: 'products:manage', resource: 'products', action: 'manage', description: 'Créer et administrer les produits' },
    { name: 'stocks:manage', resource: 'stocks', action: 'manage', description: 'Gérer les stocks' },
    { name: 'stocks:validate', resource: 'stocks', action: 'validate', description: 'Valider les mouvements de stock' },

    // Terrain et Scan
    { name: 'qr:scan', resource: 'qr', action: 'scan', description: 'Scanner les codes QR sur le terrain' },
    { name: 'movements:declare', resource: 'movements', action: 'declare', description: 'Déclarer un mouvement' },
    { name: 'movements:proof_upload', resource: 'movements', action: 'proof_upload', description: 'Téléverser des preuves (photos, GPS, justificatifs)' },

    // Cartographie et reporting
    { name: 'mapping:view', resource: 'mapping', action: 'view', description: 'Accéder à la cartographie' },
    { name: 'mapping:institutional', resource: 'mapping', action: 'institutional', description: 'Cartographie institutionnelle sectorielle' },
    { name: 'reporting:company', resource: 'reporting', action: 'company', description: 'Reporting analytique d’entreprise' },
    { name: 'reporting:institutional', resource: 'reporting', action: 'institutional', description: 'Reporting institutionnel' },
    { name: 'reporting:donor', resource: 'reporting', action: 'donor', description: 'Reporting d’impact et de subventions pour les bailleurs' },

    // Bailleurs
    { name: 'donor:funding_track', resource: 'donor', action: 'funding_track', description: 'Suivi des subventions et financements' },
    { name: 'donor:impact_track', resource: 'donor', action: 'impact_track', description: 'Suivi de durabilité et d’impact' },

    // Outils transverses
    { name: 'excel:import', resource: 'excel', action: 'import', description: 'Importer des données Excel' },
    { name: 'excel:export', resource: 'excel', action: 'export', description: 'Exporter des données Excel' },
    { name: 'audit:read', resource: 'audit', action: 'read', description: 'Consulter le journal d’audit' },
  ];

  const permRepo = dataSource.getRepository(Permission);
  const createdPermissions = new Map<string, Permission>();

  for (const p of permissionsData) {
    let perm = await permRepo.findOne({ where: { name: p.name } });
    if (!perm) {
      perm = permRepo.create(p);
      perm = await permRepo.save(perm);
      console.log(`  ✓ Permission créée : ${p.name}`);
    }
    createdPermissions.set(p.name, perm);
  }

  // 3. Matrice Rôle-Permissions
  const rolePermissionsMatrix: Partial<Record<RoleName, string[]>> = {
    [RoleName.SUPERADMIN]: permissionsData.map((p) => p.name),
    [RoleName.RESPONSABLE_ENTREPRISE]: [
      'products:read',
      'qr:scan',
      'movements:declare',
      'mapping:view',
      'reporting:company',
      'subscriptions:read',
      'excel:export',
    ],
    [RoleName.RESPONSABLE_PRODUIT]: [
      'products:read',
      'products:manage',
      'stocks:manage',
      'stocks:validate',
      'movements:declare',
      'qr:scan',
      'excel:import',
      'excel:export',
    ],
    [RoleName.AGENT_TERRAIN]: [
      'qr:scan',
      'movements:declare',
      'movements:proof_upload',
      'products:read',
    ],
    [RoleName.MINISTERE]: [
      'mapping:institutional',
      'reporting:institutional',
      'products:read',
      'excel:export',
    ],
  };

  const rolePermRepo = dataSource.getRepository(RolePermission);
  for (const [rName, permList] of Object.entries(rolePermissionsMatrix)) {
    const role = createdRoles.get(rName as RoleName);
    if (!role) continue;

    for (const pName of permList) {
      const perm = createdPermissions.get(pName);
      if (!perm) continue;

      const existing = await rolePermRepo.findOne({
        where: { roleId: role.id, permissionId: perm.id },
      });
      if (!existing) {
        const rp = rolePermRepo.create({ roleId: role.id, permissionId: perm.id });
        await rolePermRepo.save(rp);
      }
    }
  }
  console.log('  ✓ Matrice rôle-permissions initialisée.');

  // 4. Fonctionnalités et Forfaits d'Abonnement
  const featureRepo = dataSource.getRepository(SubscriptionFeature);
  const planRepo = dataSource.getRepository(SubscriptionPlan);
  const planFeatureRepo = dataSource.getRepository(PlanFeature);

  const defaultFeatures = [
    { code: 'QR_SCAN', name: 'Scan QR Code et Suivi Terrain', description: 'Scan unitaire et par lot de codes QR' },
    { code: 'STOCK_SYNC', name: 'Synchronisation de Stock ERP', description: 'Synchronisation avec Dolibarr et ERP tiers' },
    { code: 'PRODUCT_TRACKING', name: 'Traçabilité Complète des Produits', description: 'Historique des mouvements et composants' },
    { code: 'MAP_REPORTING', name: 'Cartographie Avancée', description: 'Visualisation géographique des installations' },
    { code: 'EXCEL_EXPORT', name: 'Export de Rapports Excel', description: 'Génération de rapports personnalisés' },
    { code: 'ADVANCED_KPIS', name: 'Indicateurs Avancés et IA', description: 'Analytique poussée et prévisions' },
  ];

  const createdFeatures = new Map<string, SubscriptionFeature>();
  for (const f of defaultFeatures) {
    let feat = await featureRepo.findOne({ where: { code: f.code } });
    if (!feat) {
      feat = featureRepo.create(f);
      feat = await featureRepo.save(feat);
      console.log(`  ✓ Fonctionnalité créée : ${f.code}`);
    }
    createdFeatures.set(f.code, feat);
  }

  // Plans par défaut
  const plansData = [
    {
      code: 'BASIC',
      name: 'Offre Essentielle',
      description: 'Accès au scan QR et à la traçabilité de base',
      price: 99,
      durationMonths: 12,
      features: ['QR_SCAN', 'PRODUCT_TRACKING'],
    },
    {
      code: 'ENTERPRISE',
      name: 'Offre Intégrale Entreprise',
      description: 'Toutes les fonctionnalités incluses avec cartographie et export Excel',
      price: 299,
      durationMonths: 12,
      features: ['QR_SCAN', 'STOCK_SYNC', 'PRODUCT_TRACKING', 'MAP_REPORTING', 'EXCEL_EXPORT', 'ADVANCED_KPIS'],
    },
  ];

  for (const p of plansData) {
    let plan = await planRepo.findOne({ where: { code: p.code } });
    if (!plan) {
      plan = planRepo.create({
        code: p.code,
        name: p.name,
        description: p.description,
        price: p.price,
        currency: 'EUR',
        durationMonths: p.durationMonths,
        isActive: true,
      });
      plan = await planRepo.save(plan);
      console.log(`  ✓ Forfait créé : ${p.code}`);

      for (const fCode of p.features) {
        const feat = createdFeatures.get(fCode);
        if (feat) {
          const pf = planFeatureRepo.create({
            planId: plan.id,
            featureId: feat.id,
            isEnabled: true,
          });
          await planFeatureRepo.save(pf);
        }
      }
    }
  }

  // 5. Organisation interne PHAOS
  const orgRepo = dataSource.getRepository(Organization);
  let phaosOrg = await orgRepo.findOne({ where: { code: 'PHAOS-HQ' } });
  if (!phaosOrg) {
    phaosOrg = orgRepo.create({
      name: 'PHAOS TRACE International',
      code: 'PHAOS-HQ',
      type: OrganizationType.PHAOS,
      email: 'contact@phaos-trace.org',
      phone: '+33 1 00 00 00 00',
      address: 'Siège International PHAOS TRACE',
      isActive: true,
    });
    phaosOrg = await orgRepo.save(phaosOrg);
    console.log('  ✓ Organisation interne PHAOS créée.');
  } else {
    console.log('  ℹ Organisation interne PHAOS existante.');
  }

  // 6. Provisioning Sécurisé du Premier Super Admin
  const userRepo = dataSource.getRepository(User);
  const adminUsername = process.env.SUPER_ADMIN_USERNAME || 'superadmin';
  const adminEmail = process.env.SUPER_ADMIN_EMAIL || 'admin@phaos-trace.org';
  const adminRawPassword = process.env.SUPER_ADMIN_PASSWORD || 'PhaosAdmin2026!Secure';
  const adminFirstName = process.env.SUPER_ADMIN_FIRSTNAME || 'Phaos';
  const adminLastName = process.env.SUPER_ADMIN_LASTNAME || 'Admin';

  const superAdminRole = createdRoles.get(RoleName.SUPERADMIN);
  if (!superAdminRole) {
    throw new Error('Rôle SUPERADMIN introuvable.');
  }

  let superAdminUser = await userRepo.findOne({
    where: [{ username: adminUsername }, { email: adminEmail }],
  });

  if (!superAdminUser) {
    const passwordHash = await argon2.hash(adminRawPassword, {
      type: argon2.argon2id,
      memoryCost: 2 ** 16,
      timeCost: 3,
      parallelism: 1,
    });

    superAdminUser = userRepo.create({
      username: adminUsername,
      email: adminEmail,
      passwordHash,
      firstName: adminFirstName,
      lastName: adminLastName,
      roleId: superAdminRole.id,
      organizationId: phaosOrg.id,
      isActive: true,
      isSuspended: false,
    });

    await userRepo.save(superAdminUser);
    console.log(`  ✓ Super Admin provisionné avec succès (${adminUsername} / ${adminEmail}) via Argon2id.`);
  } else {
    console.log(`  ℹ Super Admin existant (${superAdminUser.username}).`);
  }

  console.log('✅ Seed initial PHAOS TRACE terminé avec succès !');
}
