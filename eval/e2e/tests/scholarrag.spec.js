const path = require('path');
const { test, expect } = require('@playwright/test');

const FIXTURES_DIR = path.join(__dirname, '..', 'fixtures');

test.describe('ScholarRAG Full-Stack E2E (College + Research Modes)', () => {
  test('register -> create college & research workspaces -> upload PDFs -> ask questions -> verify citations and mode tools', async ({
    page,
  }) => {
    const uniqueEmail = `e2e_${Date.now()}@scholarrag.test`;

    // 1. Register a new account
    await page.goto('/auth');
    await page.getByRole('button', { name: 'Register' }).click();
    await page.fill('#auth-name', 'E2E Tester');
    await page.fill('#auth-email', uniqueEmail);
    await page.fill('#auth-password', 'TestPass123!');
    await page.getByRole('button', { name: 'Create Account' }).click();
    await expect(page).toHaveURL(/\/workspaces/);

    // ------------------------------------------------------------------
    // MODE 1: COLLEGE KNOWLEDGE ASSISTANT
    // ------------------------------------------------------------------
    await page.getByRole('button', { name: /New Workspace/i }).click();
    await page.getByRole('button', { name: /College Assistant/i }).click();
    await page.fill('#ws-name', 'E2E CS201 Algorithms');
    await page.getByRole('button', { name: 'Create Workspace' }).click();
    await expect(page).toHaveURL(/\/workspaces\/[a-f0-9]+/);
    await expect(page.getByText('College Mode')).toBeVisible();

    // Upload College PDF
    await page
      .locator('[data-testid="pdf-file-input"]')
      .setInputFiles(path.join(FIXTURES_DIR, 'college_algo_notes.pdf'));
    await expect(page.getByText('Indexed', { exact: true }).first()).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('college_algo_notes.pdf')).toBeVisible();

    // Ask grounded question and inspect expandable citation
    await page
      .locator('[data-testid="chat-input"]')
      .fill("What is the time complexity of Dijkstra's algorithm with a binary min-heap?");
    await page.locator('[data-testid="chat-submit"]').click();

    await expect(page.getByText(/O\(\(V \+ E\) log V\)|O\(\(V\+E\)log V\)|binary min-heap/i).first()).toBeVisible({
      timeout: 30000,
    });
    const collegeCitation = page.locator('[data-testid="citation-pill-0"]').first();
    await expect(collegeCitation).toBeVisible();
    await expect(collegeCitation).toContainText('college_algo_notes.pdf');
    await expect(collegeCitation).toContainText('p.1');

    await collegeCitation.click();
    const collegeSnippetBox = page.locator('[data-testid="citation-snippet-box"]').first();
    await expect(collegeSnippetBox).toBeVisible();
    await expect(collegeSnippetBox).toContainText('college_algo_notes.pdf — Page 1');

    // College Summary & Interactive Quiz check
    await page.getByRole('button', { name: 'Summary' }).click();
    await page.getByRole('button', { name: 'Generate Summary' }).click();
    await expect(page.getByText('Key Concepts')).toBeVisible({ timeout: 30000 });

    await page.getByRole('button', { name: 'Practice Quiz' }).click();
    await page.getByRole('button', { name: 'Generate Quiz' }).click();
    await expect(page.getByRole('button', { name: /Submit & Score Quiz/i })).toBeVisible({
      timeout: 30000,
    });

    // ------------------------------------------------------------------
    // MODE 2: RESEARCH PAPER INTELLIGENCE
    // ------------------------------------------------------------------
    await page.getByRole('button', { name: 'Workspaces' }).click();
    await expect(page).toHaveURL(/\/workspaces$/);

    await page.getByRole('button', { name: /New Workspace/i }).click();
    await page.getByRole('button', { name: /Research Intelligence/i }).click();
    await page.fill('#ws-name', 'E2E Efficient LLMs');
    await page.getByRole('button', { name: 'Create Workspace' }).click();
    await expect(page).toHaveURL(/\/workspaces\/[a-f0-9]+/);
    await expect(page.getByText('Research Mode')).toBeVisible();

    // Upload 2 research papers
    await page
      .locator('[data-testid="pdf-file-input"]')
      .setInputFiles(path.join(FIXTURES_DIR, 'paper_flashattention.pdf'));
    await expect(page.getByText('paper_flashattention.pdf')).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('Indexed', { exact: true })).toHaveCount(1, { timeout: 30000 });

    await page
      .locator('[data-testid="pdf-file-input"]')
      .setInputFiles(path.join(FIXTURES_DIR, 'paper_lora.pdf'));
    await expect(page.getByText('paper_lora.pdf')).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('Indexed', { exact: true })).toHaveCount(2, { timeout: 30000 });

    // Ask research question and verify citation
    await page
      .locator('[data-testid="chat-input"]')
      .fill('How does FlashAttention avoid materializing the N x N matrix in HBM?');
    await page.locator('[data-testid="chat-submit"]').click();

    const researchCitation = page.locator('[data-testid="citation-pill-0"]').first();
    await expect(researchCitation).toBeVisible({ timeout: 30000 });
    await researchCitation.click();
    await expect(page.locator('[data-testid="citation-snippet-box"]').first()).toBeVisible();

    // Verify Research Extraction Card view
    await page.getByRole('button', { name: 'Paper Extractions' }).click();
    await page.getByRole('button', { name: 'Extract Fields' }).first().click();
    await expect(page.getByText('Problem Statement').first()).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('Methodology').first()).toBeVisible();

    // Verify Research Compare view (select 2 papers)
    await page.getByRole('button', { name: 'Compare Papers' }).click();
    const compareForm = page.locator('form');
    const paperCheckboxes = compareForm.locator('input[type="checkbox"]');
    await paperCheckboxes.nth(0).check();
    await paperCheckboxes.nth(1).check();
    await page.getByRole('button', { name: 'Compare Selected' }).click();
    await expect(page.getByText('Cross-Paper Synthesis')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('table')).toContainText('paper_flashattention.pdf');
    await expect(page.locator('table')).toContainText('paper_lora.pdf');
  });
});
