import { IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

/** Largest single adjustment, either way: R$ 10.000,00. */
export const MAX_ADJUSTMENT_CENTS = 1_000_000;

export class AdjustBalanceDto {
  /** Signed cents: positive credits the player, negative debits. Never zero. */
  @IsInt()
  @Min(-MAX_ADJUSTMENT_CENTS)
  @Max(MAX_ADJUSTMENT_CENTS)
  amountCents!: number;

  /** Why — kept in the ledger memo and the audit log. */
  @IsString()
  @MinLength(3)
  @MaxLength(280)
  reason!: string;
}
