import { IsIn, IsNotEmpty, IsString, Matches } from 'class-validator';

/**
 * Contrat strict de création d'un compte Agent terrain par le Superadmin.
 * Un Agent terrain est un utilisateur opérationnel interne PHAOS TRACE :
 * sa création reste exclusivement locale (aucune synchronisation Dolibarr).
 */
export class CreateAgentTerrainDto {
  @IsString()
  @IsIn(['AGENT_TERRAIN'], {
    message: "Le rôle doit être 'AGENT_TERRAIN'.",
  })
  role!: 'AGENT_TERRAIN';

  @IsString()
  @IsNotEmpty({ message: 'Le nom est obligatoire.' })
  nom!: string;

  @IsString()
  @IsNotEmpty({ message: 'Les prénoms sont obligatoires.' })
  prenoms!: string;

  @IsString()
  @IsNotEmpty({ message: 'Le numéro de téléphone est obligatoire.' })
  telephone!: string;

  @IsString()
  @Matches(/^\d{4}$/, {
    message: 'Le code PIN doit contenir exactement 4 chiffres.',
  })
  code_pin!: string;
}
