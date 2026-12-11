import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SettingsService } from './settings.service';

@ApiTags('settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('public')
  @ApiOperation({
    summary:
      'Commission, return fee, delivery fee and confirmation window (public)',
  })
  @ApiResponse({ status: 200, description: 'Public platform settings' })
  async getPublic() {
    return {
      success: true,
      data: await this.settingsService.getPublic(),
      message: 'Settings retrieved successfully',
    };
  }
}
