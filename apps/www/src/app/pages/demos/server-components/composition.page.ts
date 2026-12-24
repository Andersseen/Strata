import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  VoltBadge,
  VoltTable,
  VoltTableBody,
  VoltTableCell,
  VoltTableHead,
  VoltTableHeader,
  VoltTableRow,
} from "@voltui/components";

import { COMPOSITION_MATRIX } from "../../../demos/composition/composition-matrix";
import { CompositionComponent } from "../../../demos/composition/composition.server-component";
import { DemoHeadingComponent } from "../../../demos/demo-heading.component";

@Component({
  selector: "strata-composition-demo-page",
  imports: [
    CompositionComponent,
    DemoHeadingComponent,
    VoltBadge,
    VoltTable,
    VoltTableBody,
    VoltTableCell,
    VoltTableHead,
    VoltTableHeader,
    VoltTableRow,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main id="main" tabindex="-1" class="demo-page section-wrap">
    <strata-demo-heading
      current="server-components"
      eyebrow="SERVER COMPONENTS · COMPOSITION"
      title="What composes, and what the build refuses"
      >A Server Component template is ordinary Angular with one rule: interaction lives behind a
      client boundary. The first part of this page renders every supported shape, so you can use it.
      The table lists the rest, including the shapes the build stops.</strata-demo-heading
    >
    <strata-composition />

    <section class="demo-section" aria-labelledby="composition-matrix-title">
      <h2 id="composition-matrix-title">The composition matrix</h2>
      <div
        class="demo-table-wrap"
        tabindex="0"
        role="group"
        aria-label="Composition matrix, scrollable"
      >
        <volt-table aria-label="Composition matrix">
          <volt-table-header>
            <volt-table-row>
              <volt-table-head>Shape</volt-table-head>
              <volt-table-head>Status</volt-table-head>
              <volt-table-head>What happens</volt-table-head>
            </volt-table-row>
          </volt-table-header>
          <volt-table-body>
            @for (row of matrix; track row.shape) {
              <volt-table-row [attr.data-status]="row.status">
                <volt-table-cell>{{ row.shape }}</volt-table-cell>
                <volt-table-cell
                  ><volt-badge
                    [variant]="
                      row.status === 'supported'
                        ? 'success'
                        : row.status === 'experimental'
                          ? 'warning'
                          : 'outline'
                    "
                    >{{ row.status }}</volt-badge
                  ></volt-table-cell
                >
                <volt-table-cell>{{ row.note }}</volt-table-cell>
              </volt-table-row>
            }
          </volt-table-body>
        </volt-table>
      </div>
      <p class="demo-footnote">
        Supported means a production build of the shape was exercised in a browser. Refused means
        the build fails with a diagnostic that names the template position. The full matrix, with
        the test behind each row, is in the documentation.
      </p>
      <p class="showcase-next"><a href="/demos/server-components">← Back to the showcase</a></p>
    </section>
  </main>`,
})
export default class CompositionDemoPage {
  protected readonly matrix = COMPOSITION_MATRIX;
}
