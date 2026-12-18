/**
 * 项目记录表格示例。
 *
 * 展示对象字段到表头、记录到数据行的对应关系。
 *
 * 帮助使用者在保留原生表格语义时自定义内容。
 */
import { Flex, Heading, Database, Table, Text } from '../../..'
import { createState, source, val } from '@/foundation'

/**
 * 提示当前选中了哪一项。
 * @param rowIndex - 行索引，从 0 开始
 * @returns 从 1 开始的项目编号和选中提示，未选时提示尚未选择
 */
function describeSelection(rowIndex: number | undefined) {
  return rowIndex === undefined ? '尚未选择项目' : `已选择项目 ${rowIndex + 1}`
}

/**
 * 按名称、负责人和进度展示项目记录，并将字段名转换为中文表头。
 * @returns 带中文表头的项目表
 * @example
 * <RecordTableExample /> // 查看各项目的负责人和进度
 */
export function RecordTableExample() {
  const selected = createState<{ rowIndex: number; columnKey: 'name' | 'progress' }>()

  /** 规则矩阵只需坐标，不提前生成十万个字段。 */
  const metricColumns = Array.from({ length: 100 }, (_, index) => index + 1)
  const metric = (row: number, column: number) => row * 100 + column
  const largeSelection = createState<{ rowIndex: number; columnKey: string | number }>()
  const largeSelectionDescription = source(largeSelection,
  // 把选中位置转换为可读的说明
  selection => {
    if (!selection) return '尚未选择数据格'
    const { rowIndex, columnKey } = selection
    return `记录 ${rowIndex + 1} · 指标 ${columnKey} · 值 ${metric(rowIndex, Number(columnKey))}`
  })

  return (
    <Flex $col>
      <Heading>Database · 项目进度</Heading>
      <Text>每行是一项记录，列顺序由 keys 明确指定。</Text>
      <Database
        data={[
          { name: '组件示例', owner: '小林', progress: '已完成' },
          { name: '使用指南', owner: '小陈', progress: '审核中' },
          { name: '发布准备', owner: '小周', progress: '待开始' },
        ]}
        keys={['name', 'owner', 'progress']}
        tableSettings={{
          $defaultColumnWidth: "wide",
          $columnWidths: { name: 'auto', owner: '100px', progress: 'compact' },
        }}
        renderParts={{
          tableHead: {
            name: () => '项目',
            owner: () => '负责人',
            progress: () => '进度',
          },
        }}
      />
      <Text>滚动表格可固定表头和首列；选择进度格可查看当前项目。</Text>
      {/* 表格位置 key 跨挂载不变，项目名在此示例中唯一标识行。 */}
      <Database
        data={Array.from({ length: 8 }, (_, index) => ({ name: `项目 ${index + 1}`, progress: `${(index + 1) * 10}%` }))}
        keys={['name', 'progress']}
        rowKey={row => row.name}
        tableSettings={{
          $stickyHeader: true,
          $stickyFirstColumn: true,
          $maxHeight: "180px",
          $cellPadding: "5.5px",
          virtual: { key: 'record-table-example' },
        }}
        selectableColumns={['progress']} cellSelection={selected}
        cellAriaLabel={{ progress: row => `查看${row.name}的进度` }}
        onCellSelect={({ rowIndex, columnKey }) => selected.set({ rowIndex, columnKey })}
      />
      <Text>{describeSelection(val(selected)?.rowIndex)}</Text>
      <Text>合成列可读取整行；紧凑表格保留提示、列宽和比例着色。</Text>
      <Database
        tableSettings={{ $compact: true, $columnMinWidths: { summary: 240 } }}
        data={[
          { name: '接口整理', detail: { owner: '小林' }, completion: 1 },
          { name: '示例校验', detail: { owner: '小陈' }, completion: 0.5 },
        ]}
        keys={['summary', 'completion']}

        cellTitle={{ summary: row => row.detail.owner }}
        cellIntensity={{ completion: row => row.completion }}
        renderParts={{
          tableHead: {
            summary: () => '任务与负责人',
            completion: () => '完成比例',
          },
          tableCell: {
            summary: (_value, _key, row, index) =>
              `${index + 1}. ${row.name} · ${row.detail.owner}`,
            completion: value => `${value * 100}%`,
          },
        }}
      />
      <Heading>Table · 大数据</Heading>
      <Text>1000 行、100 个指标列，数值为模拟数据；选择单元格查看其行、列和值。</Text>
      <Table
        rowCount={1000}
        columnCount={101}
        renderHeader={column => column === 0 ? '记录' : `指标 ${column}`}
        renderCell={(row, column) => column === 0 ? `记录 ${row + 1}` : metric(row, column)}
        $stickyHeader $stickyFirstColumn $maxHeight="400px"
        virtual={{ key: 'record-table-large-example' }}
        selectableColumns={metricColumns}
        cellSelection={largeSelection}
        cellAriaLabel={(row, column) => `查看记录 ${row + 1}的指标 ${column}`}
        onCellSelect={({ rowIndex, columnKey }) => largeSelection.set({ rowIndex, columnKey })}
      />
      <Text>{largeSelectionDescription}</Text>
    </Flex>
  )
}
