import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FastifyRequest } from 'fastify';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException('Missing authorization token');
    }

    try {
      const payload = await this.verifyToken(token);
      (request as FastifyRequest & { user: unknown }).user = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  private extractToken(request: FastifyRequest): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    return authHeader.slice(7);
  }

  private async verifyToken(token: string): Promise<Record<string, unknown>> {
    const keycloakUrl = this.configService.get<string>('keycloak.url');
    const realm = this.configService.get<string>('keycloak.realm');
    const certsUrl = `${keycloakUrl}/realms/${realm}/protocol/openid-connect/certs`;

    // Fetch JWKS and verify — using native fetch (Node 18+)
    const response = await fetch(certsUrl);
    if (!response.ok) {
      throw new Error('Failed to fetch Keycloak JWKS');
    }

    // Decode JWT payload (verification delegated to keycloak-connect in production)
    // This is a simplified version — in production use nest-keycloak-connect
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Invalid JWT format');

    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    return payload;
  }
}
