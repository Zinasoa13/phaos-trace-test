import { User } from '../modules/identity/users/entities/user.entity';
import { Role } from '../modules/identity/roles/entities/role.entity';
import { Permission } from '../modules/identity/roles/entities/permission.entity';
import { RolePermission } from '../modules/identity/roles/entities/role-permission.entity';
import { UserSession } from '../modules/identity/sessions/entities/user-session.entity';
import { AuditLog } from '../modules/audit/entities/audit-log.entity';
import { Organization } from '../modules/organizations/entities/organization.entity';
import { CompanyProfile } from '../modules/organizations/entities/company-profile.entity';
import { MinistryProfile } from '../modules/organizations/entities/ministry-profile.entity';
import { DonorProfile } from '../modules/organizations/entities/donor-profile.entity';
import { SubscriptionPlan } from '../modules/subscriptions/entities/subscription-plan.entity';
import { SubscriptionFeature } from '../modules/subscriptions/entities/subscription-feature.entity';
import { PlanFeature } from '../modules/subscriptions/entities/plan-feature.entity';
import { Subscription } from '../modules/subscriptions/entities/subscription.entity';

// Entités d'importation, lots et produits (Tâche 2.1)
import { LotImport } from '../modules/imports/entities/lot-import.entity';
import { LotProduit } from '../modules/products/entities/lot-produit.entity';
import { Produit } from '../modules/products/entities/produit.entity';

// Entité QR code (Tâche 3.2)
import { CodeQR } from '../modules/qr/entities/code-qr.entity';

export const entities = [
  User,
  Role,
  Permission,
  RolePermission,
  UserSession,
  AuditLog,
  Organization,
  CompanyProfile,
  MinistryProfile,
  DonorProfile,
  SubscriptionPlan,
  SubscriptionFeature,
  PlanFeature,
  Subscription,
  LotImport,
  LotProduit,
  Produit,
  CodeQR,
];

export {
  User,
  Role,
  Permission,
  RolePermission,
  UserSession,
  AuditLog,
  Organization,
  CompanyProfile,
  MinistryProfile,
  DonorProfile,
  SubscriptionPlan,
  SubscriptionFeature,
  PlanFeature,
  Subscription,
  LotImport,
  LotProduit,
  Produit,
  CodeQR,
};
