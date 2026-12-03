import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { GoogleIdTokenVerifier } from './google-id-token.verifier';

@Module({
  imports: [
    PassportModule,
    JwtModule.register({}), // Configuration is done in strategy
    ConfigModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, GoogleIdTokenVerifier],
  exports: [AuthService],
})
export class AuthModule {}
