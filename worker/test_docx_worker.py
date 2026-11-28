import io,json,tempfile,unittest,zipfile
from pathlib import Path
from docx_worker import demo_template,render,inventory,validate_template,prepare_template,package,roots,text,NS,W,upgrade_environmental_layout

class DocumentTests(unittest.TestCase):
    def test_form_control_textbox_does_not_displace_centered_header(self):
        from docx import Document
        from lxml import etree as E
        drawing='http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'
        vml='urn:schemas-microsoft-com:vml'
        word_vml='urn:schemas-microsoft-com:office:word'
        d=Document(self.template)
        heading=d.sections[0].header.add_paragraph('INTERNATIONAL PHARMACEUTICALS, INC.')
        heading.alignment=1
        shape_xml=f'''<w:r xmlns:w="{NS['w']}" xmlns:wp="{drawing}" xmlns:v="{vml}" xmlns:w10="{word_vml}">
          <w:drawing><wp:anchor behindDoc="0"><wp:positionH relativeFrom="margin"><wp:align>left</wp:align></wp:positionH>
          <wp:extent cx="1504315" cy="600075"/><wp:wrapSquare wrapText="bothSides"/>
          <w:txbxContent><w:p><w:r><w:t>Form No.: F-QCL-04 Revision No.: 01</w:t></w:r></w:p></w:txbxContent>
          </wp:anchor></w:drawing>
          <w:pict><v:shape style="position:absolute;width:118.45pt;height:47.25pt;z-index:251659264;">
          <v:textbox><w:txbxContent><w:p><w:r><w:t>Form No.: F-QCL-04 Revision No.: 01</w:t></w:r></w:p></w:txbxContent></v:textbox>
          <w10:wrap type="square" anchorx="margin"/></v:shape></w:pict></w:r>'''
        heading._p.append(E.fromstring(shape_xml.encode()))
        unrelated=E.fromstring(shape_xml.replace('Form No.: F-QCL-04 Revision No.: 01','Unrelated logo').encode())
        heading._p.append(unrelated)
        source=self.folder/'wrapped-header.docx';d.save(source)
        original=source.read_bytes()
        fields={token:'Example' for token in validate_template(original)['tokens']}
        payload={'fields':fields,'rows':[{'test':'SPC','criterion':'Nmt 100','value':'0','remarks':''}]}
        outputs=[self.folder/name for name in ['rendered.docx','prepared.docx','upgraded.docx']]
        render(source,payload,outputs[0])
        prepare_template(original,outputs[1])
        upgrade_environmental_layout(original,outputs[2])
        for output in outputs:
            with self.subTest(output=output.name):
                header=roots(package(output.read_bytes()))['word/header1.xml']
                anchors=header.findall('.//{'+drawing+'}anchor')
                self.assertEqual(anchors[0].get('behindDoc'),'1')
                self.assertIsNotNone(anchors[0].find('{'+drawing+'}wrapNone'))
                self.assertIsNone(anchors[0].find('{'+drawing+'}wrapSquare'))
                self.assertEqual(anchors[0].find('{'+drawing+'}extent').get('cx'),'1504315')
                self.assertEqual(anchors[1].get('behindDoc'),'0')
                shapes=header.findall('.//{'+vml+'}shape')
                self.assertIn('z-index:-251659264',shapes[0].get('style'))
                self.assertIn('width:118.45pt;height:47.25pt',shapes[0].get('style'))
                self.assertEqual(shapes[0].find('{'+word_vml+'}wrap').get('type'),'none')
                self.assertEqual(shapes[0].find('{'+word_vml+'}wrap').get('anchorx'),'margin')
                self.assertEqual(shapes[1].find('{'+word_vml+'}wrap').get('type'),'square')
                self.assertEqual(header.xpath('.//w:pPr/w:jc/@w:val',namespaces=NS),['center'])
        self.assertEqual(source.read_bytes(),original)

    def test_oos_single_brace_tokens_fill_split_runs_in_body_and_header(self):
        from docx import Document
        from docx_worker import render_oos
        d=Document()
        d.sections[0].header.paragraphs[0].text='MLIR/{type}-{year}-{number}'
        p=d.add_paragraph('Lot No: ')
        for fragment in ['{batch','No','} = ','{result}']:p.add_run(fragment).bold=fragment=='No'
        source=self.folder/'oos.docx';d.save(source)
        values={'type':'FG','year':'2026','number':'205','batchNo':'EYJ169','result':'TNTC'}
        render_oos(source.read_bytes(),values,self.folder/'oos-out.docx')
        out=Document(self.folder/'oos-out.docx')
        self.assertEqual(out.paragraphs[-1].text,'Lot No: EYJ169 = TNTC')
        self.assertEqual(out.sections[0].header.paragraphs[0].text,'MLIR/FG-2026-205')
        d.add_paragraph('{includedProducts}');d.save(source)
        render_oos(source.read_bytes(),{**values,'includedProducts':'OPKL - EYJ170\nOPKL - EYJ171'},self.folder/'oos-out.docx')
        last=Document(self.folder/'oos-out.docx').paragraphs[-1]
        self.assertEqual(last.text,'OPKL - EYJ170\nOPKL - EYJ171')
        self.assertEqual(len(last._p.xpath('.//w:br')),1)
        with self.assertRaisesRegex(ValueError,'Unresolved template token: result'):
            render_oos(source.read_bytes(),{k:v for k,v in values.items() if k!='result'},self.folder/'x.docx')

    def test_oos_lot_table_lists_each_included_product_or_na(self):
        from docx import Document
        from docx_worker import render_oos
        d=Document();t=d.add_table(rows=2,cols=4)
        for c,label in zip(t.rows[0].cells,['Lot Numbers','Status','Date','Remarks']):c.text=label
        for c,label in zip(t.rows[1].cells,['{incBatchNo}','{incStatus}','{dateDeviation}','{incParameter} = {incResult}']):c.text=label
        source=self.folder/'lots.docx';d.save(source)
        values={'incStatus':'FAILED','dateDeviation':'11/20/2026','incParameter':'P. aeruginosa','incResult':'Positive'}
        rows=lambda:[[c.text for c in r.cells] for r in Document(self.folder/'lots-out.docx').tables[0].rows[1:]]
        render_oos(source.read_bytes(),{**values,'incBatchNo':'EYK13\nEYK14'},self.folder/'lots-out.docx')
        self.assertEqual(rows(),[['EYK13','FAILED','11/20/2026','P. aeruginosa = Positive'],['EYK14','FAILED','11/20/2026','P. aeruginosa = Positive']])
        render_oos(source.read_bytes(),{**values,'incBatchNo':'N/A'},self.folder/'lots-out.docx')
        self.assertEqual(rows(),[['N/A']*4])

    def test_product_type_is_editable_as_purpose_and_blank_parentheses_are_removed(self):
        from docx import Document
        from docx_worker import report_details
        d=Document(self.template)
        paragraph=d.add_paragraph('Purpose ')
        for fragment in ['(', '{{ty', 'pe}}', ')']:
            paragraph.add_run(fragment)
        source=self.folder/'type.docx';d.save(source)
        fields={k:'filled' for k in validate_template(source.read_bytes())['tokens']}
        fields['type']=''
        keys={item['key'] for item in report_details(source.read_bytes(),fields,True,True)['optionalFields']}
        self.assertIn('purpose',keys);self.assertNotIn('type',keys)
        self.assertNotIn('purpose',{item['key'] for item in report_details(source.read_bytes(),fields,True)['optionalFields']})
        for value,expected in [('', 'Purpose'),('7th Withdrawal','Purpose (7th Withdrawal)')]:
            fields['type']=value;output=self.folder/'type-output.docx'
            render(source,{'fields':fields,'rows':[{'test':'SPC','criterion':'Nmt 100','value':'0','remarks':'Passed'}]},output)
            self.assertIn(expected,[p.text for p in Document(output).paragraphs])

    def test_persistent_details_keep_filled_optional_tokens_editable_and_protected_fields_hidden(self):
        from docx import Document
        from docx_worker import report_details
        d=Document(self.template)
        d.add_paragraph('Manufactured: {{date.mfd}} Expiry: {{exp.date}} Fill: {{fill.vol}}')
        d.add_paragraph('Analyst: {{analyst}} Overall: {{overallRemarks}} Facility: {{facility}} Area: {{area}}')
        source=self.folder/'persistent-details.docx';d.save(source)
        fields={k:'filled' for k in validate_template(source.read_bytes())['tokens']}
        self.assertEqual(report_details(source.read_bytes(),fields)['optionalFields'],[])
        keys={item['key'] for item in report_details(source.read_bytes(),fields,True)['optionalFields']}
        self.assertTrue({'manufactureDate','expiryDate','fillVolume'}<=keys)
        self.assertNotIn('analyst',keys);self.assertNotIn('overallRemarks',keys)
        self.assertNotIn('facility',keys);self.assertNotIn('area',keys)

    def test_missing_metadata_and_incomplete_cc_are_detected_and_filled(self):
        from docx import Document
        from docx_worker import report_details
        d=Document(self.template)
        table=d.add_table(rows=3,cols=3)
        for row,label,value in zip(table.rows,['Date Mfd.','Fill Vol./Wt.','Requested by'],['{{date.mfd}}','','QC']):
            row.cells[0].text=label;row.cells[1].text=':';row.cells[2].text=value
        d.sections[0].footer.add_paragraph('cc. File,')
        source=self.folder/'optional.docx';d.save(source)
        fields={k:'filled' for k in validate_template(source.read_bytes())['tokens']}
        fields['date.mfd']=''
        details=report_details(source.read_bytes(),fields)
        keys={item['key'] for item in details['optionalFields']}
        self.assertTrue({'manufactureDate','fillVolume','additionalCC'}<=keys)
        self.assertNotIn('requestedBy',keys)
        fields.update({'date.mfd':'10/01/2026','manufactureDate':'10/01/2026','fillVolume':'60 mL','additionalCC':'QCL-1'})
        output=self.folder/'optional-output.docx'
        render(source,{'fields':fields,'rows':[{'test':'SPC','criterion':'Nmt 100','value':'0','remarks':'Passed'}]},output)
        docs=roots(package(output.read_bytes()))
        self.assertTrue(any('cc. File, QCL-1' in text(root) for root in docs.values()))
        self.assertIn('60 mL',text(docs['word/document.xml']))
        self.assertEqual(report_details(output.read_bytes(),fields)['optionalFields'],[])

    def test_cc_detection_preserves_page_fields_in_shared_footer_paragraph(self):
        from docx import Document
        from docx_worker import report_details
        from lxml import etree as E
        d=Document(self.template);p=d.sections[0].footer.add_paragraph('Page 1 of 1')
        r=E.SubElement(p._p,W+'r');E.SubElement(r,W+'instrText').text=' PAGE '
        p.add_run('cc. File, {{requested.by}} ')
        source=self.folder/'shared-footer.docx';d.save(source)
        fields={k:'filled' for k in validate_template(source.read_bytes())['tokens']};fields['requested.by']='';fields['additionalCC']='QCL-1'
        self.assertEqual(report_details(source.read_bytes(),{**fields,'additionalCC':''})['incompleteCC'],['File,'])
        output=self.folder/'shared-output.docx'
        render(source,{'fields':fields,'rows':[{'test':'SPC','criterion':'Nmt 100','value':'0','remarks':'Passed'}]},output)
        docs=roots(package(output.read_bytes()))
        self.assertTrue(any('Page 1 of 1cc. File, QCL-1' in text(root) for root in docs.values()))
        self.assertTrue(any(root.xpath('.//w:instrText[text()=" PAGE "]',namespaces=NS) for root in docs.values()))

    def test_finished_goods_footer_keeps_only_file_and_preserves_remarks_and_page_fields(self):
        from docx import Document
        from lxml import etree as E
        d=Document(self.template);footer=d.sections[0].footer
        footer.add_paragraph('REMARKS: {{overall.remarks}}')
        p=footer.add_paragraph('Page 1 of 1')
        E.SubElement(p.add_run()._r,W+'instrText').text=' PAGE '
        for fragment in ['cc. ', 'Fi', 'le, ', '{{requested.by}}', ' ']:
            p.add_run(fragment)
        d.add_paragraph('cc. Body recipient')
        source=self.folder/'finished-goods.docx';d.save(source)
        fields=dict.fromkeys(validate_template(source.read_bytes())['tokens'],'')
        rows=[{'test':'SPC','criterion':'Nmt 100','value':'0','remarks':'Passed'}]
        for label,category,cc in [
            ('FG',None,'cc. File'),
            ('Finished Goods',None,'cc. File'),
            ('Custom label','FG','cc. File'),
            ('Semi-Finished Goods',None,'cc. File, QCL-1 '),
            ('Finished Goods','SFG','cc. File, QCL-1 '),
        ]:
            with self.subTest(label=label,category=category):
                values={**fields,'sample.category':label,'requested.by':'QCL-1','additionalCC':'Other',
                    'overallRemarks':'PASSED','overall.remarks':'PASSED'}
                if category is not None:values['sample.categoryCode']=category
                output=self.folder/'footer-output.docx'
                render(source,{'fields':values,'rows':rows},output)
                docs=roots(package(output.read_bytes()))
                footer=docs['word/footer1.xml']
                self.assertIn('Page 1 of 1'+cc,[text(p) for p in footer.findall(W+'p')])
                self.assertTrue(footer.xpath('.//w:instrText[text()=" PAGE "]',namespaces=NS))
                self.assertIn('REMARKS: PASSED',text(footer))
                self.assertIn('cc. Body recipient',text(docs['word/document.xml']))

    def test_complete_cc_and_intentional_signature_blanks_are_preserved(self):
        from docx import Document
        from docx_worker import report_details
        d=Document(self.template);d.sections[0].footer.add_paragraph('cc. File, QCL-1')
        d.add_paragraph('Approved by: {{approvedBy}}')
        source=self.folder/'complete-cc.docx';d.save(source)
        fields={k:'filled' for k in validate_template(source.read_bytes())['tokens']};fields['approvedBy']='';fields['additionalCC']='Other'
        self.assertEqual(report_details(source.read_bytes(),fields)['optionalFields'],[])
        output=self.folder/'complete-output.docx'
        render(source,{'fields':fields,'rows':[{'test':'SPC','criterion':'Nmt 100','value':'0','remarks':'Passed'}]},output)
        docs=roots(package(output.read_bytes()))
        self.assertTrue(any('cc. File, QCL-1' in text(root) for root in docs.values()))
        self.assertFalse(any('QCL-1 Other' in text(root) for root in docs.values()))

    def test_optional_values_can_be_left_blank(self):
        from docx import Document
        from docx_worker import report_details
        d=Document(self.template);d.add_paragraph('Batch/Lot Size: {{batch.size}}');d.sections[0].footer.add_paragraph('cc. File,')
        source=self.folder/'blank-optionals.docx';d.save(source)
        fields={k:'' for k in validate_template(source.read_bytes())['tokens']}
        output=self.folder/'blank-output.docx'
        render(source,{'fields':fields,'rows':[{'test':'SPC','criterion':'Nmt 100','value':'0','remarks':'Passed'}]},output)
        self.assertIn('additionalCC',{item['key'] for item in report_details(source.read_bytes(),fields)['optionalFields']})
        self.assertTrue(any('cc. File,' in text(root) for root in roots(package(output.read_bytes())).values()))

    def test_overall_passed_is_bold_underlined_without_styling_label(self):
        from lxml import etree as E
        from docx_worker import replace_tokens
        for token in ['overallRemarks','overall.remarks']:
            p=E.fromstring(('<w:p xmlns:w="'+NS['w']+'"><w:r><w:t>REMARKS: {{'+token+'}} end</w:t></w:r></w:p>').encode())
            replace_tokens(p,{token:'PASSED'})
            self.assertEqual(text(p),'REMARKS: PASSED end')
            passed=p.xpath('./w:r[w:t="PASSED"]',namespaces=NS)[0]
            self.assertEqual(passed.xpath('./w:rPr/w:b/@w:val',namespaces=NS),['1'])
            self.assertEqual(passed.xpath('./w:rPr/w:u/@w:val',namespaces=NS),['single'])
            self.assertFalse(p.xpath('./w:r[w:t="REMARKS: "]/w:rPr/w:b',namespaces=NS))

    def test_environmental_data_weight_preserves_bold_headings(self):
        from docx import Document
        d=Document(self.template);header=d.sections[0].header
        header.add_paragraph().add_run('{{sample.name}}').bold=True
        heading=header.add_paragraph();heading.add_run('MICROBIOLOGY ANALYSIS REPORT').bold=True
        for col in [2,3]:
            for run in d.tables[0].cell(1,col).paragraphs[0].runs:run.bold=True
        source=self.folder/'bold.docx';d.save(source);out=self.folder/'regular.docx';upgrade_environmental_layout(source.read_bytes(),out)
        docs=roots(package(out.read_bytes()))
        metadata=next(p for n,r in docs.items() if 'header' in n for p in r.xpath('.//w:p',namespaces=NS) if '{{sample.name}}' in text(p))
        self.assertEqual(metadata.xpath('./w:r/w:rPr/w:b/@w:val',namespaces=NS),['0'])
        heading=next(p for n,r in docs.items() if 'header' in n for p in r.xpath('.//w:p',namespaces=NS) if text(p)=='MICROBIOLOGY ANALYSIS REPORT')
        self.assertNotEqual(heading.xpath('./w:r/w:rPr/w:b/@w:val',namespaces=NS),['0'])
        for token in ['{{value}}','{{remarks}}']:
            p=next(p for p in docs['word/document.xml'].xpath('.//w:p',namespaces=NS) if token in text(p))
            self.assertEqual(p.xpath('./w:r/w:rPr/w:b/@w:val',namespaces=NS),['0'])
    def test_environmental_analyst_date_excludes_time_but_release_header_keeps_it(self):
        from docx import Document
        d=Document(self.template);d.add_paragraph('Date&Time Released: {{releaseDate}}');d.sections[0].footer.add_paragraph('Date: {{releaseDate}}')
        source=self.folder/'dated.docx';d.save(source);upgraded=self.folder/'dated-upgraded.docx';upgrade_environmental_layout(source.read_bytes(),upgraded)
        fields={k:'' for k in validate_template(upgraded.read_bytes())['tokens']};fields.update({'releaseDate':'10/08/2026 @ 11:23 AM','d.release':'10/08/2026'})
        output=self.folder/'dated-result.docx';render(upgraded,{'fields':fields,'rows':[{'test':'SPC','criterion':'Nmt 100','value':'0','remarks':'Passed'}]},output)
        docs=roots(package(output.read_bytes()))
        self.assertIn('Date&Time Released: 10/08/2026 @ 11:23 AM',text(docs['word/document.xml']))
        footer=' '.join(text(r) for n,r in docs.items() if 'footer' in n)
        self.assertIn('Date: 10/08/2026',footer);self.assertNotIn('11:23',footer)
    def test_environmental_layout_upgrade_and_empty_block_override(self):
        source=self.environmental_fixture(blocks=1);template=self.folder/'prepared.docx';prepare_template(source.read_bytes(),template)
        upgraded=self.folder/'upgraded.docx';upgrade_environmental_layout(template.read_bytes(),upgraded)
        tokens=validate_template(upgraded.read_bytes())['tokens']
        self.assertIn('facility',tokens);self.assertIn('area',tokens);self.assertIn('type',tokens)
        fields={k:'' for k in tokens};fields.update({'facility':'PF2','area':'Compounding','type':'Hair and Body Care'})
        rows=[{'test':'SPC','location':str(i),'criterion':'Nmt 100 cfu','value':str(i),'remarks':'Passed','groupKey':'SPC'} for i in range(2)]
        out=self.folder/'rendered.docx';render(upgraded,{'fields':fields,'rows':rows,'renderOptions':{'environmental':True,'blocks':{'tests':{'mergeColumns':[]}}}},out)
        docs=roots(package(out.read_bytes()));root=docs['word/document.xml']
        self.assertIn('PF2 Compounding Area (Hair and Body Care)',' '.join(text(r) for r in docs.values()))
        for col in [1,3]:self.assertEqual(len(root.xpath(f'.//w:tr/w:tc[{col}]/w:tcPr/w:vMerge',namespaces=NS)),2)
        for col in [2,4,5]:self.assertEqual(len(root.xpath(f'.//w:tr/w:tc[{col}]/w:tcPr/w:vMerge',namespaces=NS)),0)
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.folder=Path(self.tmp.name);self.template=self.folder/'template.docx';demo_template(self.template)
    def tearDown(self):self.tmp.cleanup()
    def test_no_historical_results_in_template(self):
        report=inventory(self.template.read_bytes())
        all_text=' '.join(p['text'] for p in report['paragraphs'])
        self.assertNotIn('Passed',all_text);self.assertNotIn('Negative',all_text)
    def test_actual_zero_and_units_survive_generation(self):
        payload={'fields':{'sample.name':'Example','sample.ml':'ML-FG-26-0001','sample.batch':'B1','sample.received':'2026-09-23','analysisDate':'2026-09-24','logbookReference':'MIC-1 p.5','analyst':'Development analyst'},'rows':[{'test':'SPC','criterion':'Nmt 50 cfu/g','value':'0 cfu/g','remarks':''},{'test':'Molds and Yeast','criterion':'Nmt 10 cfu/g','value':'Nmt 10 cfu/g','remarks':''}]}
        output=self.folder/'generated.docx';render(self.template,payload,output)
        parts=package(output.read_bytes());all_text=' '.join(text(r) for r in roots(parts).values())
        self.assertIn('0 cfu/g',all_text);self.assertNotIn('{{',all_text);self.assertNotIn('Passed',all_text)
        original=roots(package(self.template.read_bytes()))['word/document.xml'];actual=roots(parts)['word/document.xml']
        from lxml import etree as E
        self.assertEqual(E.tostring(original.find('.//{'+NS['w']+'}sectPr')),E.tostring(actual.find('.//{'+NS['w']+'}sectPr')))
    def test_page_fields_preserved(self):
        info=validate_template(self.template.read_bytes());self.assertIn('sample.ml',info['tokens'])
    def test_unresolved_tokens_fail(self):
        with self.assertRaises(ValueError):render(self.template,{'fields':{},'rows':[]},self.folder/'bad.docx')
    def test_external_relationships_rejected(self):
        source=zipfile.ZipFile(self.template);out=io.BytesIO()
        with zipfile.ZipFile(out,'w') as z:
            for n in source.namelist():z.writestr(n,source.read(n))
            z.writestr('word/test.rels',b'<Relationship TargetMode="External" Target="https://example.org"/>')
        with self.assertRaises(ValueError):package(out.getvalue())
    def test_preparation_removes_historical_name_and_list_marker(self):
        from docx import Document
        from docx.oxml import OxmlElement
        d=Document();d.core_properties.author='Historical Analyst'
        h=d.sections[0].header;h.add_paragraph('Requested by');h.add_paragraph(':');p=h.add_paragraph('Historical Analyst')
        num=OxmlElement('w:numPr');p._p.get_or_add_pPr().append(num)
        source=self.folder/'historical.docx';output=self.folder/'prepared.docx';d.save(source)
        prepare_template(source.read_bytes(),output);parts=package(output.read_bytes());header=roots(parts)['word/header1.xml']
        self.assertNotIn('Historical Analyst',text(header))
        value=next(p for p in header.xpath('.//w:p',namespaces=NS) if '{{requestedBy}}' in text(p))
        self.assertEqual(value.xpath('./w:pPr/w:numPr',namespaces=NS),[])
        from lxml import etree as E
        self.assertEqual(len(E.fromstring(parts['docProps/core.xml'])),0)
    def test_preparation_removes_incubation_instruction_but_keeps_parameter_style(self):
        from docx import Document
        d=Document();table=d.add_table(rows=2,cols=4)
        for cell,label in zip(table.rows[0].cells,['PARAMETERS','SPECIFICATIONS','ACTUAL RESULTS','Remarks']):cell.text=label
        parameter=table.rows[1].cells[0];parameter.paragraphs[0].text='After 48 hrs. of incubation:';label=parameter.add_paragraph();label.add_run('Standard Plate Count (SPC)').bold=True
        table.rows[1].cells[1].text='Nmt 50 cfu/g';table.rows[1].cells[2].text='Historical result';table.rows[1].cells[3].text='Passed'
        source=self.folder/'historical-incubation.docx';output=self.folder/'prepared-incubation.docx';d.save(source)
        prepared=prepare_template(source.read_bytes(),output);self.assertEqual(prepared['instances'][0]['label'],'Standard Plate Count (SPC)')
        document=roots(package(output.read_bytes()))['word/document.xml'];cell=document.xpath('.//w:body/w:tbl/w:tr[2]/w:tc[1]',namespaces=NS)[0]
        self.assertNotIn('incubation',text(cell).lower());self.assertEqual(text(cell),'Standard Plate Count (SPC)')
        label_run=cell.xpath('.//w:r[w:t[contains(.,"Standard Plate Count")]]',namespaces=NS)[0]
        self.assertTrue(label_run.xpath('./w:rPr/w:b',namespaces=NS))
    def environmental_fixture(self,blocks=2):
        from docx import Document
        d=Document();header=d.sections[0].header
        for label,value in [('Name of Sample','Historical Product'),('Batch/Lot No.','OLD01'),('Logbook','Historical ML'),('Area','Filling'),('Temperature','25'),('Relative Humidity','60')]:
            header.add_paragraph(label);header.add_paragraph(':');header.add_paragraph(value)
        d.sections[0].footer.paragraphs[0].text='Historical Analyst'
        for test in ['Standard Plate Count (SPC)','Molds and Yeast'][:blocks]:
            t=d.add_table(rows=3,cols=5);t.style='Table Grid'
            for c,v in zip(t.rows[0].cells,['Analysis Desired','Area / Location','Standard Specifications','Actual Results','Remarks']):c.text=v
            for i in [1,2]:
                for c,v in zip(t.rows[i].cells,[test,'Nozzle '+str(i),'Nmt 100 cfu','Historical Result','Passed']):c.text=v
            t.cell(1,0).merge(t.cell(2,0)).text=test;t.cell(1,2).merge(t.cell(2,2)).text='Nmt 100 cfu'
        source=self.folder/'environmental.docx';d.save(source);return source
    def test_environmental_preparation_preserves_two_blocks_and_inherits_merged_criteria(self):
        source=self.environmental_fixture();out=self.folder/'prepared-env.docx';info=prepare_template(source.read_bytes(),out)
        self.assertEqual(set(info['blocks']),{'spc','my'})
        self.assertEqual(len(info['environmentalPattern']['blocks'][0]['instances']),2)
        self.assertEqual(info['environmentalPattern']['blocks'][0]['instances'][1]['criterion'],'Nmt 100 cfu')
        content=' '.join(text(r) for r in roots(package(out.read_bytes())).values())
        for historical in ['Historical Product','OLD01','Historical ML','Historical Analyst','Historical Result','Passed']:self.assertNotIn(historical,content)
        self.assertIn('rows.spc',content);self.assertIn('rows.my',content)
        self.assertNotIn('logbookReference',content)
        self.assertIn('sample.ml',validate_template(out.read_bytes())['tokens'])
    def test_preparation_clears_all_paragraphs_in_a_header_value_cell(self):
        from docx import Document
        d=Document(self.environmental_fixture());table=d.sections[0].header.add_table(rows=1,cols=3,width=d.sections[0].page_width)
        table.cell(0,0).text='Logbook';table.cell(0,1).text=':';table.cell(0,2).text='ML-EM-26-0001';table.cell(0,2).add_paragraph('ML-EM-26-0002')
        source=self.folder/'multi-ml.docx';d.save(source);output=self.folder/'multi-ml-prepared.docx';manifest=prepare_template(source.read_bytes(),output)
        content=' '.join(text(r) for r in roots(package(output.read_bytes())).values())
        self.assertNotIn('ML-EM-26-0001',content);self.assertNotIn('ML-EM-26-0002',content)
        self.assertFalse(any('Unmapped historical ML' in issue for issue in manifest['issues']))
    def test_two_blocks_render_independent_results_with_safe_vertical_merges(self):
        source=self.environmental_fixture();template=self.folder/'prepared-env.docx';info=prepare_template(source.read_bytes(),template)
        fields={k:'Current '+k for k in validate_template(template.read_bytes())['tokens'] if k not in ['test','location','criterion','value','remarks'] and not k.startswith('rows.')}
        rows=lambda test:[{'test':test,'location':'Nozzle '+str(i),'criterion':'Nmt 100 cfu','value':str(i-1)+' cfu','remarks':'','groupKey':test} for i in [1,2]]
        output=self.folder/'two-blocks.docx';render(template,{'fields':fields,'blocks':{'spc':rows('SPC'),'my':rows('MY')},'renderOptions':{'blocks':info['blocks']}},output)
        root=roots(package(output.read_bytes()))['word/document.xml']
        for table in root.xpath('./w:body/w:tbl',namespaces=NS):
            self.assertEqual(len(table.findall(W+'tr')),3)
            for col in [1,3]:self.assertEqual(len(table.xpath(f'./w:tr/w:tc[{col}]/w:tcPr/w:vMerge',namespaces=NS)),2)
            for col in [2,4,5]:self.assertEqual(len(table.xpath(f'./w:tr/w:tc[{col}]/w:tcPr/w:vMerge',namespaces=NS)),0)
        self.assertIn('0 cfu',text(root));self.assertNotIn('{{',text(root))
        with self.assertRaisesRegex(ValueError,'Only test and specification'):
            render(template,{'fields':fields,'blocks':{'spc':rows('SPC'),'my':rows('MY')},'renderOptions':{'blocks':{'spc':{'mergeColumns':[3]}}}},self.folder/'bad.docx')
    def test_missing_named_output_block_is_rejected(self):
        source=self.environmental_fixture();template=self.folder/'prepared-env.docx';prepare_template(source.read_bytes(),template)
        with self.assertRaisesRegex(ValueError,'Missing rows for block'):
            fields={k:'' for k in validate_template(template.read_bytes())['tokens'] if not k.startswith('rows.')}
            render(template,{'fields':fields,'blocks':{'spc':[{'test':'SPC','location':'Nozzle','criterion':'Nmt 100 cfu','value':'0','remarks':''}]}},self.folder/'missing.docx')
    def test_environmental_preparation_repairs_a_missing_footer_package(self):
        from docx import Document
        d=Document(self.environmental_fixture())
        for section in d.sections:
            for reference in list(section._sectPr.findall(W+'footerReference')):
                d.part.drop_rel(reference.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'));section._sectPr.remove(reference)
        source=self.folder/'without-footer.docx';d.save(source)
        output=self.folder/'footer-repaired.docx';prepare_template(source.read_bytes(),output)
        self.assertIn('sample.ml',validate_template(output.read_bytes())['tokens'])
        parts=package(output.read_bytes());self.assertTrue(any(n.startswith('word/footer') for n in parts))
        self.assertIn(b'/footer',parts['word/_rels/document.xml.rels'])
    def test_source_unmerged_rows_remain_unmerged(self):
        from docx import Document
        d=Document(self.environmental_fixture(blocks=1))
        for merge in d._element.xpath('.//w:vMerge'):merge.getparent().remove(merge)
        for row in d.tables[0].rows[1:]:row.cells[0].text='Standard Plate Count (SPC)';row.cells[2].text='Nmt 100 cfu'
        source=self.folder/'unmerged.docx';d.save(source);output=self.folder/'unmerged-prepared.docx'
        info=prepare_template(source.read_bytes(),output);self.assertEqual(info['blocks']['tests']['mergeColumns'],[])
if __name__=='__main__':unittest.main()
