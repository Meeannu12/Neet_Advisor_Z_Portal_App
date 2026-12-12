import { MigrationInterface, QueryRunner } from "typeorm";

export class AlignInsightsWithConcreteContract1795700000000 implements MigrationInterface {
    name = 'AlignInsightsWithConcreteContract1795700000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "college_seats" ADD COLUMN IF NOT EXISTS "hostelFeeDescription" text`);

        await queryRunner.query(`ALTER TABLE "closing_ranks" ADD COLUMN IF NOT EXISTS "stateId" character varying(20)`);
        await queryRunner.query(`ALTER TABLE "closing_ranks" ADD COLUMN IF NOT EXISTS "displayCount" integer`);

        await queryRunner.query(`ALTER TABLE "seat_allotments" ADD COLUMN IF NOT EXISTS "stateId" character varying(20)`);
        await queryRunner.query(`ALTER TABLE "seat_allotments" ADD COLUMN IF NOT EXISTS "choiceNumber" integer`);

        await queryRunner.query(`ALTER TABLE "seat_matrices" ADD COLUMN IF NOT EXISTS "displayValue" character varying(50)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "seat_matrices" DROP COLUMN IF EXISTS "displayValue"`);
        await queryRunner.query(`ALTER TABLE "seat_allotments" DROP COLUMN IF EXISTS "choiceNumber"`);
        await queryRunner.query(`ALTER TABLE "seat_allotments" DROP COLUMN IF EXISTS "stateId"`);
        await queryRunner.query(`ALTER TABLE "closing_ranks" DROP COLUMN IF EXISTS "displayCount"`);
        await queryRunner.query(`ALTER TABLE "closing_ranks" DROP COLUMN IF EXISTS "stateId"`);
        await queryRunner.query(`ALTER TABLE "college_seats" DROP COLUMN IF EXISTS "hostelFeeDescription"`);
    }
}
