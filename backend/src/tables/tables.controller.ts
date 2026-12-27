import { Controller, Get, Headers, UseGuards } from '@nestjs/common';
import { langOf } from '../i18n/i18n';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TablesService, TableInfo } from './tables.service';

// Lobby — requires a logged-in player.
@Controller('tables')
@UseGuards(JwtAuthGuard)
export class TablesController {
  constructor(private readonly tables: TablesService) {}

  @Get()
  list(@Headers('x-lang') lang?: string): Promise<TableInfo[]> {
    return this.tables.list(langOf(lang));
  }
}
