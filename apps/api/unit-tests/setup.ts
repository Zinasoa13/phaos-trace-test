jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  InjectDataSource: () => () => undefined,
  TypeOrmModule: {
    forFeature: () => ({}),
    forRoot: () => ({}),
    forRootAsync: () => ({}),
  },
}));

jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  Interval: () => () => undefined,
  Timeout: () => () => undefined,
  ScheduleModule: { forRoot: () => ({}) },
}));

jest.mock('@nestjs/event-emitter', () => ({
  EventEmitter2: class EventEmitter2 {},
  EventEmitterModule: { forRoot: () => ({}) },
  OnEvent: () => () => undefined,
}));

jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
  JwtModule: { register: () => ({}), registerAsync: () => ({}) },
}));
