import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const PRICING_VERSION = '2024-01';

async function main() {
  console.log('🌱 Seeding pricing catalog...');

  // OpenAI Models
  const openaiModels = [
    {
      provider: 'openai',
      model: 'gpt-4',
      inputPer1mUsd: 30.0,
      outputPer1mUsd: 60.0,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: PRICING_VERSION,
      isActive: true,
    },
    {
      provider: 'openai',
      model: 'gpt-4-turbo',
      inputPer1mUsd: 10.0,
      outputPer1mUsd: 30.0,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: PRICING_VERSION,
      isActive: true,
    },
    {
      provider: 'openai',
      model: 'gpt-4-vision-preview',
      inputPer1mUsd: 10.0,
      outputPer1mUsd: 30.0,
      visionPerPageUsd: 0.01,
      visionPerImageUsd: 0.01,
      pricingVersion: PRICING_VERSION,
      isActive: true,
    },
    {
      provider: 'openai',
      model: 'gpt-3.5-turbo',
      inputPer1mUsd: 0.5,
      outputPer1mUsd: 1.5,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: PRICING_VERSION,
      isActive: true,
    },
  ];

  // Anthropic Models
  const anthropicModels = [
    {
      provider: 'anthropic',
      model: 'claude-3-opus',
      inputPer1mUsd: 15.0,
      outputPer1mUsd: 75.0,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: PRICING_VERSION,
      isActive: true,
    },
    {
      provider: 'anthropic',
      model: 'claude-3-sonnet',
      inputPer1mUsd: 3.0,
      outputPer1mUsd: 15.0,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: PRICING_VERSION,
      isActive: true,
    },
    {
      provider: 'anthropic',
      model: 'claude-3-haiku',
      inputPer1mUsd: 0.25,
      outputPer1mUsd: 1.25,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: PRICING_VERSION,
      isActive: true,
    },
  ];

  // Google Models
  const googleModels = [
    {
      provider: 'google',
      model: 'gemini-pro',
      inputPer1mUsd: 0.5,
      outputPer1mUsd: 1.5,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: PRICING_VERSION,
      isActive: true,
    },
    {
      provider: 'google',
      model: 'gemini-pro-vision',
      inputPer1mUsd: 0.25,
      outputPer1mUsd: 0.25,
      visionPerPageUsd: null,
      visionPerImageUsd: null,
      pricingVersion: PRICING_VERSION,
      isActive: true,
    },
  ];

  const allModels = [...openaiModels, ...anthropicModels, ...googleModels];

  // Inserir ou atualizar modelos (upsert)
  for (const modelData of allModels) {
    const existing = await prisma.aiPricing.findUnique({
      where: {
        provider_model: {
          provider: modelData.provider,
          model: modelData.model,
        },
      },
    });

    if (existing) {
      await prisma.aiPricing.update({
        where: {
          provider_model: {
            provider: modelData.provider,
            model: modelData.model,
          },
        },
        data: {
          inputPer1mUsd: modelData.inputPer1mUsd,
          outputPer1mUsd: modelData.outputPer1mUsd,
          visionPerPageUsd: modelData.visionPerPageUsd,
          visionPerImageUsd: modelData.visionPerImageUsd,
          pricingVersion: modelData.pricingVersion,
          isActive: modelData.isActive,
        },
      });
      console.log(`🔄 Updated: ${modelData.provider}/${modelData.model}`);
    } else {
      await prisma.aiPricing.create({
        data: modelData,
      });
      console.log(`✅ Created: ${modelData.provider}/${modelData.model}`);
    }
  }

  console.log(`\n✨ Seeding completed! ${allModels.length} models seeded.`);
  console.log(`📊 Pricing version: ${PRICING_VERSION}`);
}

main()
  .catch((e) => {
    console.error('❌ Error seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

