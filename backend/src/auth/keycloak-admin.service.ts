import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { UserRole } from '../users/entities/user.entity';

interface KeycloakRole {
  id: string;
  name: string;
}

@Injectable()
export class KeycloakAdminService {
  private readonly logger = new Logger(KeycloakAdminService.name);

  constructor(private readonly config: ConfigService) {}

  async syncUserRole(keycloakId: string, role: UserRole): Promise<void> {
    await this.withAdminToken(async (keycloakUrl, realm, token) => {
      await this.replaceUserRole(keycloakUrl, realm, token, keycloakId, role);
    });
  }

  async sendPasswordResetEmail(keycloakId: string): Promise<void> {
    await this.withAdminToken(async (keycloakUrl, realm, token) => {
      await axios.put(
        `${keycloakUrl}/admin/realms/${realm}/users/${keycloakId}/execute-actions-email`,
        ['UPDATE_PASSWORD'],
        { headers: this.headers(token) },
      );
    });
  }

  private async replaceUserRole(
    keycloakUrl: string,
    realm: string,
    token: string,
    keycloakId: string,
    role: UserRole,
  ): Promise<void> {
    const rolesResponse = await axios.get<KeycloakRole[]>(
      `${keycloakUrl}/admin/realms/${realm}/roles`,
      { headers: this.headers(token) },
    );
    const targetRole = rolesResponse.data.find((item) => item.name === role);
    if (!targetRole) {
      throw new Error(`Keycloak realm role "${role}" does not exist`);
    }

    const mappingsResponse = await axios.get<KeycloakRole[]>(
      `${keycloakUrl}/admin/realms/${realm}/users/${keycloakId}/role-mappings/realm`,
      { headers: this.headers(token) },
    );
    const appRoleNames = new Set(Object.values(UserRole));
    const currentAppRoles = mappingsResponse.data.filter((item) => appRoleNames.has(item.name as UserRole));
    const rolesToRemove = currentAppRoles.filter((item) => item.name !== role);
    const targetAlreadyAssigned = currentAppRoles.some((item) => item.name === role);

    if (rolesToRemove.length > 0) {
      await axios.delete(
        `${keycloakUrl}/admin/realms/${realm}/users/${keycloakId}/role-mappings/realm`,
        { headers: this.headers(token), data: rolesToRemove },
      );
    }

    if (!targetAlreadyAssigned) {
      try {
        await axios.post(
          `${keycloakUrl}/admin/realms/${realm}/users/${keycloakId}/role-mappings/realm`,
          [targetRole],
          { headers: this.headers(token) },
        );
      } catch (error) {
        if (rolesToRemove.length > 0) {
          try {
            await axios.post(
              `${keycloakUrl}/admin/realms/${realm}/users/${keycloakId}/role-mappings/realm`,
              rolesToRemove,
              { headers: this.headers(token) },
            );
          } catch (restoreError) {
            this.logger.error(
              `Failed to restore Keycloak roles for user ${keycloakId}: ${this.errorMessage(restoreError)}`,
            );
          }
        }
        throw error;
      }
    }
  }

  private async withAdminToken<T>(
    operation: (keycloakUrl: string, realm: string, token: string) => Promise<T>,
  ): Promise<T> {
    const keycloakUrl = this.config.get<string>('keycloak.url');
    const realm = this.config.get<string>('keycloak.realm');
    if (!keycloakUrl || !realm) {
      throw new BadGatewayException('Keycloak admin configuration is missing');
    }

    try {
      const clientSecret = this.config.get<string>('keycloak.adminSecret');
      const credentials = clientSecret
        ? {
            grant_type: 'client_credentials',
            client_id: 'admin-cli',
            client_secret: clientSecret,
          }
        : {
            grant_type: 'password',
            username: this.config.get<string>('keycloak.adminUser') ?? 'admin',
            password: this.config.get<string>('keycloak.adminPassword') ?? '',
          };
      const tokenResponse = await axios.post(
        `${keycloakUrl}/realms/master/protocol/openid-connect/token`,
        new URLSearchParams(credentials),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
      );
      const token = tokenResponse.data.access_token as string | undefined;
      if (!token) {
        throw new Error('Keycloak admin token was not returned');
      }

      return await operation(keycloakUrl, realm, token);
    } catch (error) {
      this.logger.error(`Keycloak admin operation failed: ${this.errorMessage(error)}`);
      throw new BadGatewayException('Keycloak user-management operation failed');
    }
  }

  private headers(token: string): Record<string, string> {
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
