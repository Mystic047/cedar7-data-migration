import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './modules/prisma/prisma.module';
import { KafkaModule } from './modules/kafka/kafka.module';
import { WebsocketModule } from './modules/websocket/websocket.module';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { CryptoModule } from './common/crypto/crypto.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { ConnectionsModule } from './modules/connections/connections.module';
import { DiscoveryModule } from './modules/discovery/discovery.module';
import { DependencyResolverModule } from './modules/dependency-resolver/dependency-resolver.module';
import { EntitiesModule } from './modules/entities/entities.module';
import { MappingEngineModule } from './modules/mapping-engine/mapping-engine.module';
import { PrecheckModule } from './modules/precheck/precheck.module';
import { DryRunModule } from './modules/dry-run/dry-run.module';
import { ExecutionModule } from './modules/execution/execution.module';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module';
import { CutoverModule } from './modules/cutover/cutover.module';
import { SignoffModule } from './modules/signoff/signoff.module';
import appConfig from './common/config/app.config';
import databaseConfig from './common/config/database.config';
import kafkaConfig from './common/config/kafka.config';
import keycloakConfig from './common/config/keycloak.config';
import s3Config from './common/config/s3.config';
import { observabilityConfig } from './common/config/observability.config';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, kafkaConfig, keycloakConfig, s3Config, observabilityConfig],
      envFilePath: ['.env', '.env.example'],
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    KafkaModule,
    WebsocketModule,
    HealthModule,
    AuthModule,
    CryptoModule,
    ProjectsModule,
    ConnectionsModule,
    DiscoveryModule,
    DependencyResolverModule,
    EntitiesModule,
    MappingEngineModule,
    PrecheckModule,
    DryRunModule,
    ExecutionModule,
    ReconciliationModule,
    CutoverModule,
    SignoffModule,
  ],
})
export class AppModule {}
