import { Test, TestingModule } from '@nestjs/testing';
import { AlerteAnomalieService } from './alerte-anomalie.service';

describe('AlerteAnomalieService', () => {
  let service: AlerteAnomalieService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [AlerteAnomalieService],
    }).compile();

    service = module.get<AlerteAnomalieService>(AlerteAnomalieService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
