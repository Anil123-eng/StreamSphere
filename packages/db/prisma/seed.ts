/**
 * Seed script (Assessment 03 evidence + local demo).
 * Creates one user per role, a small catalog with assets/renditions, and an
 * active PREMIUM subscription for the viewer so playback can be demonstrated.
 *
 * Idempotent: uses upserts keyed on natural unique fields.
 */
import { PrismaClient, Role, Plan, ContentType, ContentStatus, AssetKind, AssetStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('Password123!', 10);

  const users = [
    { email: 'admin@streamsphere.test', name: 'Ada Admin', role: Role.ADMIN },
    { email: 'editor@streamsphere.test', name: 'Ed Editor', role: Role.CONTENT_EDITOR },
    { email: 'ops@streamsphere.test', name: 'Op Ops', role: Role.MEDIA_OPS },
    { email: 'support@streamsphere.test', name: 'Sue Support', role: Role.SUBSCRIPTION_SUPPORT },
    { email: 'viewer@streamsphere.test', name: 'Vic Viewer', role: Role.VIEWER },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role },
      create: { ...u, passwordHash },
    });
  }

  const viewer = await prisma.user.findUniqueOrThrow({ where: { email: 'viewer@streamsphere.test' } });

  // Active premium subscription for the viewer.
  const existingSub = await prisma.subscription.findFirst({ where: { userId: viewer.id, status: 'ACTIVE' } });
  if (!existingSub) {
    await prisma.subscription.create({
      data: {
        userId: viewer.id,
        plan: Plan.PREMIUM,
        status: 'ACTIVE',
        startedAt: new Date(),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
        autoRenew: true,
      },
    });
  }

  const categories = [
    { name: 'Documentary', slug: 'documentary' },
    { name: 'Drama', slug: 'drama' },
    { name: 'Sci-Fi', slug: 'sci-fi' },
  ];
  for (const c of categories) {
    await prisma.category.upsert({ where: { slug: c.slug }, update: { name: c.name }, create: c });
  }
  const allCats = await prisma.category.findMany();

  const titles = [
    { title: 'Blue Planet Reimagined', slug: 'blue-planet-reimagined', genre: 'Documentary', type: ContentType.MOVIE, durationSeconds: 5400, year: 2024, cat: 'documentary' },
    { title: 'Neon Horizon', slug: 'neon-horizon', genre: 'Sci-Fi', type: ContentType.MOVIE, durationSeconds: 7200, year: 2025, cat: 'sci-fi' },
    { title: 'The Quiet Harbor', slug: 'the-quiet-harbor', genre: 'Drama', type: ContentType.SERIES, durationSeconds: 2700, year: 2023, cat: 'drama' },
  ];

  for (const t of titles) {
    const content = await prisma.content.upsert({
      where: { slug: t.slug },
      update: { title: t.title, status: ContentStatus.PUBLISHED },
      create: {
        title: t.title,
        slug: t.slug,
        description: `${t.title} — a StreamSphere demo title.`,
        type: t.type,
        status: ContentStatus.PUBLISHED,
        genre: t.genre,
        releaseYear: t.year,
        maturityRating: 'PG-13',
        durationSeconds: t.durationSeconds,
        publishedAt: new Date(),
      },
    });

    const cat = allCats.find((c) => c.slug === t.cat)!;
    await prisma.contentCategory.upsert({
      where: { contentId_categoryId: { contentId: content.id, categoryId: cat.id } },
      update: {},
      create: { contentId: content.id, categoryId: cat.id },
    });

    // Source asset + one rendition + thumbnail asset.
    const asset = await prisma.mediaAsset.create({
      data: {
        contentId: content.id,
        kind: AssetKind.SOURCE,
        storageKey: `media/${content.slug}/source.mp4`,
        mimeType: 'video/mp4',
        sizeBytes: BigInt(1024 * 1024 * 120),
        checksum: `sha256:${content.slug}-source`,
        status: AssetStatus.READY,
        renditions: {
          create: { resolution: '1920x1080', bitrateKbps: 5000, codec: 'h264', container: 'mp4' },
        },
      },
    });

    await prisma.mediaAsset.create({
      data: {
        contentId: content.id,
        kind: AssetKind.THUMBNAIL,
        storageKey: `media/${content.slug}/thumb.jpg`,
        mimeType: 'image/jpeg',
        status: AssetStatus.READY,
      },
    });

    await prisma.content.update({ where: { id: content.id }, data: { thumbnailAssetId: asset.id } });
  }

  console.log('Seed complete. Demo users (password: Password123!):');
  for (const u of users) console.log(`  ${u.role.padEnd(20)} ${u.email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());