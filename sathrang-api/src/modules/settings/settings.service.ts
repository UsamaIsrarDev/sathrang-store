import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DEFAULT_SETTINGS, parseSetting } from './setting-values';
import type { SettingKey, SettingValues } from './settings.types';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get<K extends SettingKey>(key: K): Promise<SettingValues[K]> {
    const row = await this.prisma.setting.findUnique({ where: { key } });
    return row ? parseSetting(key, row.value) : DEFAULT_SETTINGS[key];
  }

  async set<K extends SettingKey>(
    key: K,
    value: SettingValues[K],
  ): Promise<SettingValues[K]> {
    // Parsed first, so only the known fields are stored.
    const parsed = parseSetting(key, value);
    const json = parsed as unknown as Prisma.InputJsonObject;
    await this.prisma.setting.upsert({
      where: { key },
      create: { key, value: json },
      update: { value: json },
    });
    return parsed;
  }
}
