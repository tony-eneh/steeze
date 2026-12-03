import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** Admin-editable platform settings and the value used when one is missing. */
export const SETTING_DEFAULTS = {
  commission_percentage: 10,
  return_courier_fee: 2500,
  auto_confirm_days: 2,
  delivery_fee: 0,
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getNumber(key: SettingKey): Promise<number> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key },
    });
    const value = setting ? parseFloat(setting.value) : NaN;
    return Number.isFinite(value) ? value : SETTING_DEFAULTS[key];
  }

  /**
   * The settings customers and designers are told about: commission, fees
   * and the confirmation window. Public, so the landing site and the app can
   * show current numbers instead of hard-coding them.
   */
  async getPublic() {
    const rows = await this.prisma.platformSetting.findMany({
      where: { key: { in: Object.keys(SETTING_DEFAULTS) } },
    });
    const byKey = new Map(rows.map((row) => [row.key, parseFloat(row.value)]));
    const read = (key: SettingKey) => {
      const value = byKey.get(key);
      return value !== undefined && Number.isFinite(value)
        ? value
        : SETTING_DEFAULTS[key];
    };

    return {
      commissionPercentage: read('commission_percentage'),
      returnCourierFee: read('return_courier_fee'),
      autoConfirmDays: read('auto_confirm_days'),
      returnWindowDays: read('auto_confirm_days'),
      deliveryFee: read('delivery_fee'),
      currency: 'NGN',
    };
  }
}
