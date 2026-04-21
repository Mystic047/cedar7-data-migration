import { Module } from '@nestjs/common';
import { KeycloakConnectModule as KeycloakAuthModule } from 'nest-keycloak-connect';
import { ConfigService } from '@nestjs/config';

@Module({
  imports: [
    KeycloakAuthModule.registerAsync({
      useFactory: (configService: ConfigService) => ({
        authServerUrl: configService.get<string>('keycloak.url') ?? '',
        realm: configService.get<string>('keycloak.realm') ?? '',
        clientId: configService.get<string>('keycloak.clientId') ?? '',
        secret: configService.get<string>('keycloak.clientSecret') ?? '',
      }),
      inject: [ConfigService],
    }),
  ],
  exports: [KeycloakAuthModule],
})
export class AuthModule {}
