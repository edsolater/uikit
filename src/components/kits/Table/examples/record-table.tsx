/**
 * 项目记录表格示例。
 *
 * 展示对象字段到表头、记录到数据行的对应关系。
 *
 * 帮助使用者在保留原生表格语义时自定义内容。
 */
import { Flex, Heading, Table, Text } from '../../..'
import { createState, source, val } from '@/foundation'

/**
 * 用从一开始的项目序号描述当前选择；未选时给出提示。
 */
function describeSelection(rowIndex: number | undefined) {
  return rowIndex === undefined ? '尚未选择项目' : `已选择项目 ${rowIndex + 1}`
}

/**
 * 按名称、负责人和进度展示项目记录，并将字段名转换为中文表头。
 */
export function RecordTableExample() {
  const selected = createState<{ rowIndex: number; columnKey: 'name' | 'progress' }>()

  /** 大表的数据列，保持完整顺序交给 Table。 */
  const metricKeys = Array.from({ length: 100 }, (_, index) => `metric${index + 1}`)

  /** 一千条确定性模拟记录；每个指标值由其行列位置决定。 */
  const largeRows = Array.from({ length: 1000 }, (_, rowIndex) => ({
    name: `记录 ${rowIndex + 1}`,
    ...Object.fromEntries(metricKeys.map((key, columnIndex) => [key, rowIndex * 100 + columnIndex + 1])),
  }))

  /** 大表的受控选格，详情从完整记录读取。 */
  const largeSelection = createState<{ rowIndex: number; columnKey: string } | undefined>(undefined)

  /** 当前选择对应的完整记录与指标值。 */
  const largeSelectionDescription = source(largeSelection, selection => {
    if (!selection) return '尚未选择数据格'
    const row = largeRows[selection.rowIndex]
    return `${row.name} · 指标 ${metricKeys.indexOf(selection.columnKey) + 1} · 值 ${row[selection.columnKey]}`
  })

  /** 数据列的中文表头与可访问名称。 */
  const metricHeaders = Object.fromEntries(metricKeys.map((key, index) => [key, () => `指标 ${index + 1}`]))
  const metricLabels = Object.fromEntries(metricKeys.map((key, index) => [key, (row: { name: string }) => `查看${row.name}的指标 ${index + 1}`]))
  return (
    <Flex $col>
      <Heading>Table · 项目进度</Heading>
      <Text>每行是一项记录，列顺序由 keys 明确指定。</Text>
      <Table
        data={[
          { name: '组件示例', owner: '小林', progress: '已完成' },
          { name: '使用指南', owner: '小陈', progress: '审核中' },
          { name: '发布准备', owner: '小周', progress: '待开始' },
        ]}
        keys={['name', 'owner', 'progress']}
        $defaultColumnWidth="wide"
        $columnWidths={{ name: 'auto', owner: '100px', progress: 'compact' }}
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
      <Table
        data={Array.from({ length: 8 }, (_, index) => ({ name: `项目 ${index + 1}`, progress: `${(index + 1) * 10}%` }))}
        keys={['name', 'progress']}
        $stickyHeader $stickyFirstColumn $maxHeight="180px" $cellPadding="5.5px"
        virtual={{ key: 'record-table-example', rowKey: row => row.name }}
        selectableColumns={['progress']} cellSelection={selected}
        cellAriaLabel={{ progress: row => `查看${row.name}的进度` }}
        onCellSelect={({ rowIndex, columnKey }) => selected.set({ rowIndex, columnKey })}
      />
      <Text>{describeSelection(val(selected)?.rowIndex)}</Text>
      <Text>合成列可读取整行；紧凑表格保留提示、列宽和比例着色。</Text>
      <Table
        $compact
        $columnMinWidths={{ summary: 240 }}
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
        data={largeRows}
        keys={['name', ...metricKeys]}
        $stickyHeader $stickyFirstColumn $maxHeight="400px"
        virtual={{ key: 'record-table-large-example', rowKey: row => row.name }}
        selectableColumns={metricKeys}
        cellSelection={largeSelection}
        cellAriaLabel={metricLabels}
        onCellSelect={({ rowIndex, columnKey }) => { largeSelection.set({ rowIndex, columnKey }) }}
        renderParts={{ tableHead: { name: () => '记录', ...metricHeaders } }}
      />
      <Text>{largeSelectionDescription}</Text>
    </Flex>
  )
}
