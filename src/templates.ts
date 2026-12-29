import { block, uid, type Kind, type Flow } from "./engine.ts";
export const example = {
  name: "Aria Shah",
  amount: 14500,
  priority: "high",
  date: "2026-09-01",
  raw: '{"units":12}',
};
export function template(
  name: string,
  sample: unknown,
  steps: [Kind, string?, Record<string, string>?][],
): Flow {
  const nodes = steps.map(([type, label, c], i) =>
    block(type, i * 260, 0, label, c, "step" + (i + 1)),
  );
  return {
    id: uid(),
    name,
    nodes,
    edges: nodes.slice(1).map((n, i) => ({
      source: nodes[i].id,
      target: n.id,
      id: uid(),
      sourceHandle: "out",
    })),
    sample: JSON.stringify(sample, null, 2),
    active: false,
    favorite: false,
    updated: Date.now(),
  };
}
export function route(
  name = "Order routing",
  field = "amount",
  value = "10000",
  sample: unknown = { name: "Aria Shah", amount: 14500 },
) {
  const f = template(name, sample, [
    ["Form", "New order"],
    ["Condition", "Check value", { field, value }],
    ["Notify", "Priority alert", { message: "Review {{trigger.name}}" }],
    ["Record", "Save order"],
    ["Merge", "Collect results"],
  ]);
  const [, , yes, no, end] = f.nodes;
  yes.position = { x: 530, y: -119 };
  no.position = { x: 530, y: 119 };
  end.position = { x: 790, y: 0 };
  f.edges = [
    f.edges[0],
    ...["yes", "no"].flatMap((p, i) => [
      { source: "step2", target: "step" + (3 + i), id: uid(), sourceHandle: p },
      {
        source: "step" + (3 + i),
        target: "step5",
        id: uid(),
        sourceHandle: "out",
      },
    ]),
  ];
  return f;
}
export const templates: [Flow, string][] = [
  [route(), "Alert above ₹10,000 or store a standard order."],
  [
    template("Customer enquiries", example, [
      ["Form"],
      ["Text"],
      ["Record", undefined, { table: "leads" }],
    ]),
    "Capitalize names and store leads.",
  ],
  [
    template("Surat weather", {}, [
      ["Manual"],
      ["HTTP"],
      [
        "Transform",
        "Temperature",
        {
          mapping:
            '{"celsius":"{{previous.response.body.current.temperature_2m}}"}',
        },
      ],
    ]),
    "Read live temperature from Open-Meteo.",
  ],
  [
    template("Repository report", {}, [
      ["Schedule"],
      ["HTTP", "React repository", { service: "GitHub" }],
      [
        "Notify",
        "Stars",
        {
          message: "React · {{previous.response.body.stargazers_count}} stars",
        },
      ],
    ]),
    "Report React stars hourly on an active local server.",
  ],
  [
    template("Outstanding invoices", example, [
      ["Manual"],
      ["Filter"],
      ["Record", undefined, { table: "overdue" }],
    ]),
    "Store outstanding amounts above 10,000.",
  ],
  [
    template("Parse shipment", example, [
      ["Webhook"],
      ["JSON"],
      ["Transform", "Pack", { mapping: '{"count":"{{previous.units}}"}' }],
      ["Respond", "Confirm", { body: '{"accepted":"{{previous.count}}"}' }],
    ]),
    "Parse a payload and return the accepted quantity.",
  ],
  [
    template("CSV shortlist", { raw: "name,amount\nAria,14500\nDev,900" }, [
      ["Manual"],
      ["CSV"],
      ["Filter"],
    ]),
    "Keep high-value CSV rows.",
  ],
  [
    template("Service health", {}, [
      ["Manual"],
      ["HTTP", "Sample task", { service: "Todo" }],
      [
        "Transform",
        "Status",
        { mapping: '{"status":"{{previous.response.status}}"}' },
      ],
    ]),
    "Check the JSONPlaceholder response status.",
  ],
  [
    template("Task priority", example, [["Form"], ["Set"], ["Notify"]]),
    "Mark a task high priority and notify the inbox.",
  ],
  [
    template("Validate intake", example, [
      ["Form"],
      ["Text", undefined, { format: "trim" }],
      [
        "Filter",
        undefined,
        { field: "name", operator: "!=", value: "unknown" },
      ],
      ["Record"],
    ]),
    "Trim a name and skip “unknown”.",
  ],
  [
    template("Production planning", { units: 80 }, [
      ["Manual", "Batch request"],
      ["Math", "Minutes needed", { field: "units", value: "4" }],
      [
        "Transform",
        "Shift plan",
        { mapping: '{"minutes":"{{previous.units}}"}' },
      ],
      ["Record", "Save plan", { table: "shifts" }],
    ]),
    "Estimate machine time at four minutes per unit.",
  ],

  [
    template(
      "Top invoices",
      { raw: "name,amount\nAria,5500\nDev,11000\nIra,8400" },
      [["Manual"], ["CSV"], ["Sort"], ["Limit", "Top two", { count: "2" }]],
    ),
    "Rank invoice amounts and return the two largest.",
  ],
  [
    template(
      "Clean contact list",
      [{ name: "Aria" }, { name: "Dev" }, { name: "Aria" }],
      [
        ["Manual"],
        ["Unique", "Distinct names"],
        ["Record", "Save contacts", { table: "contacts" }],
      ],
    ),
    "Keep the first row for each name and save the clean list.",
  ],
  [
    template(
      "Shift output",
      [{ units: 42 }, { units: 38 }],
      [
        ["Manual"],
        ["Aggregate", "Total units", { field: "units" }],
        [
          "Notify",
          "Shift report",
          { message: "Units produced: {{previous.sum}}" },
        ],
      ],
    ),
    "Total the completed units and send an inbox summary.",
  ],
  [
    template(
      "Stock watch",
      [
        { sku: "A1", qty: 7 },
        { sku: "B2", qty: 24 },
      ],
      [
        ["Manual"],
        ["Filter", "Low stock", { field: "qty", operator: "<", value: "10" }],
        ["Record", "Restock queue", { table: "stock" }],
      ],
    ),
    "Find stock levels below ten units and store the list for review.",
  ],
];
