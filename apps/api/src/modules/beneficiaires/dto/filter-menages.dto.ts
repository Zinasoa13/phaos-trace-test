import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { CanalMenage, TypeOperationMenage } from '../entities/beneficiaire.entity';

export class FilterMenagesDto {
  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @IsEnum(TypeOperationMenage)
  type_operation?: TypeOperationMenage;

  @IsOptional()
  @IsEnum(CanalMenage)
  canal?: CanalMenage;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  disponibleUniquement?: boolean;

  @IsOptional()
  @IsString()
  lot?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2000)
  limit?: number = 500;
}
