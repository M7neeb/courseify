<script lang="ts">
  // What the IQ test measures, how it scores, its limits and the papers behind it.
  import { t } from '../../i18n/i18n.ts';
  import { PART_ORDER } from '../../core/iq/attempt.ts';

  const LIMITS = ['limit1', 'limit2', 'limit3', 'limit4', 'limit5'];
  // Reference lists stay in their original form in every language.
  const PAPERS = [
    'Bock, R. D., & Mislevy, R. J. (1982). Adaptive EAP estimation of ability in a microcomputer environment. Applied Psychological Measurement, 6(4), 431–444.',
    'Carpenter, P. A., Just, M. A., & Shell, P. (1990). What one intelligence test measures: A theoretical account of the processing in the Raven Progressive Matrices Test. Psychological Review, 97(3), 404–431.',
    'Condon, D. M., & Revelle, W. (2014). The International Cognitive Ability Resource: Development and initial validation of a public-domain measure. Intelligence, 43, 52–64.',
    'Brunetti, R., Del Gatto, C., & Delogu, F. (2014). eCorsi: Implementation and testing of the Corsi block-tapping task for digital tablets. Frontiers in Psychology, 5, 939.',
    'Scharfen, J., Peters, J. M., & Holling, H. (2018). Retest effects in cognitive ability tests: A meta-analysis. Intelligence, 67, 44–66.',
    'Woods, D. L., et al. (2011). Improving digit span assessment of short-term verbal memory. Journal of Clinical and Experimental Neuropsychology, 33(1), 101–111.',
    'Zorowitz, S., et al. (2023). An item response theory analysis of the matrix reasoning item bank (MaRs-IB). Behavior Research Methods.'
  ];
</script>

<section class="cf-tests cf-tests-about">
  <a class="cf-tests-back" href="#/tests/iq">{t('tests.iq.title')}</a>
  <header class="cf-tests-head">
    <h1>{t('tests.about.title')}</h1>
    <p class="cf-tests-lead">{t('tests.about.lead')}</p>
  </header>

  <h2>{t('tests.about.partsTitle')}</h2>
  <dl class="cf-tests-parts">
    {#each PART_ORDER as part (part)}
      <div>
        <dt>{t('tests.part.' + part)}</dt>
        <dd>{t('tests.about.' + part)}</dd>
      </div>
    {/each}
  </dl>

  <h2>{t('tests.about.scoreTitle')}</h2>
  <p>{t('tests.about.score1')}</p>
  <p>{t('tests.about.score4')}</p>
  <p>{t('tests.about.score5')}</p>
  <p>{t('tests.about.score2')}</p>
  <p>{t('tests.about.score3')}</p>

  <h2>{t('tests.about.accuracyTitle')}</h2>
  <p>{t('tests.about.accuracy1')}</p>
  <p>{t('tests.about.accuracy2')}</p>
  <p>{t('tests.about.accuracy4')}</p>
  <p class="cf-tests-note">{t('tests.about.accuracy3')}</p>

  <h2>{t('tests.about.limitsTitle')}</h2>
  <ul class="cf-tests-rules">
    {#each LIMITS as key (key)}
      <li>{t('tests.about.' + key)}</li>
    {/each}
  </ul>

  <h2>{t('tests.about.sourcesTitle')}</h2>
  <p>{t('tests.about.sources')}</p>
  <ol class="cf-tests-papers">
    {#each PAPERS as paper (paper)}
      <li>{paper}</li>
    {/each}
  </ol>
</section>
