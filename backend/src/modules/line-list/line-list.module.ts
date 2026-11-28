import { Module } from '@nestjs/common';
import { LineListController } from './line-list.controller.js';
import { LineListExcelParser } from './line-list-excel.parser.js';
import { LineListService } from './line-list.service.js';

@Module({
  controllers: [LineListController],
  providers: [LineListExcelParser, LineListService],
  exports: [LineListService],
})
export class LineListModule {}
