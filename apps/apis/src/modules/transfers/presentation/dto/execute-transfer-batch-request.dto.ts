import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsObject, IsUUID, ValidateNested } from "class-validator";

export class TransferItemRequestDto {
  @IsUUID()
  playerOutId!: string;

  @IsUUID()
  playerInId!: string;
}

export class ExecuteTransferBatchRequestDto {
  @IsUUID()
  gameweekId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(15)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => TransferItemRequestDto)
  transfers!: TransferItemRequestDto[];
}
