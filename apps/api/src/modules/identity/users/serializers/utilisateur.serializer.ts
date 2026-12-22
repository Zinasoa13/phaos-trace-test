import { User } from '../entities/user.entity';

export function serialiserUtilisateur(user: User) {
  return {
    id: user.id,
    nom_utilisateur: user.username,
    email: user.email,
    prenom: user.firstName,
    prenoms: user.firstName,
    nom: user.lastName,
    nom_organisation: user.organization?.name ?? null,
    type: user.organization?.type ?? null,
    nom_responsable: user.organization?.responsableNom ?? null,
    telephone: user.telephone ?? user.phoneNumber ?? null,
    contact: user.organization?.contactResponsable ?? user.phoneNumber ?? null,
    adresse: user.address ?? null,
    sous_role: user.subRole ?? null,
    dolibarr_tiers_id: user.dolibarrTiersId ?? null,
    est_actif: user.isActive,
    est_suspendu: user.isSuspended,
    doit_changer_mot_de_passe: user.doitChangerMotDePasse,
    type_agent: user.agentType ?? null,
    id_role: user.roleId,
    id_organisation: user.organizationId ?? null,
    id_entrepot: user.entrepotId ?? null,
    date_creation: user.createdAt,
    date_mise_a_jour: user.updatedAt,
    role: user.role
      ? {
          id: user.role.id,
          nom: user.role.name,
          libelle: user.role.label,
        }
      : null,
    organisation: user.organization
      ? {
          id: user.organization.id,
          nom: user.organization.name,
          code: user.organization.code,
          type: user.organization.type,
          email: user.organization.email ?? null,
          contact: user.organization.contactResponsable ?? user.organization.phone ?? null,
          adresse: user.organization.address ?? null,
          nom_responsable: user.organization.responsableNom ?? null,
          dolibarr_tiers_id: user.organization.dolibarrTiersId ?? null,
        }
      : null,
    projet_ids: user.projet_ids,
    nom_projet:
      user.role?.name === 'MINISTERE' && (user.projet_ids?.length ?? 0) === 0
        ? null
        : undefined,
    regions: user.regions,
  };
}
