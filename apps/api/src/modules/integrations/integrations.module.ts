import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';

export interface ErpAdapter {
  readonly adapterName: string;
  getStatus(): { connected: boolean; mode: string };
}

@Injectable()
export class ErpStubAdapter implements ErpAdapter {
  readonly adapterName = 'standalone-erp-stub';
  getStatus() {
    return {
      connected: false,
      mode: 'STANDALONE_PHASE_1',
      note: 'ERP sync & Keycloak OIDC SSO enabled in Phase 8 via external_identity_map',
    };
  }
}

@ApiTags('Integrations')
@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly erpAdapter: ErpStubAdapter) {}

  @Public()
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'campusconnect-api',
      erpAdapter: this.erpAdapter.getStatus(),
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  controllers: [IntegrationsController],
  providers: [ErpStubAdapter],
  exports: [ErpStubAdapter],
})
export class IntegrationsModule {}
