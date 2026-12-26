import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  REQUIRED_ANY_PERMISSIONS_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from '../decorators/require-permissions.decorator';
import type { AuthUserDto } from '../interfaces/auth.interfaces';

const FORBIDDEN_MSG = 'No tienes permisos suficientes para realizar esta acción';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const requiredAll = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    const requiredAny = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_ANY_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (
      (!requiredAll || requiredAll.length === 0) &&
      (!requiredAny || requiredAny.length === 0)
    ) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthUserDto }>();
    const userPermissions = request.user?.permissions ?? [];

    if (requiredAll && requiredAll.length > 0) {
      const hasAll = requiredAll.every((perm) => userPermissions.includes(perm));
      if (!hasAll) {
        throw new ForbiddenException(FORBIDDEN_MSG);
      }
    }

    if (requiredAny && requiredAny.length > 0) {
      const hasAny = requiredAny.some((perm) => userPermissions.includes(perm));
      if (!hasAny) {
        throw new ForbiddenException(FORBIDDEN_MSG);
      }
    }

    return true;
  }
}
