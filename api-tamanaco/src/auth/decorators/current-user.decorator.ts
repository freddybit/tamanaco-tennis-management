import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthUserDto } from '../interfaces/auth.interfaces';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUserDto | undefined => {
    const request = ctx.switchToHttp().getRequest<{ user?: AuthUserDto }>();
    return request.user;
  },
);
