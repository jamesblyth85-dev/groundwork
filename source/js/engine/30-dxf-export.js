// ==============================================================================================================
// engine/30-dxf-export.js – buildDXF: the sheet as a DXF in GDA2020 MGA coordinates (model space) with the title block in paper space; layers, linetypes, 3D pipes and surfaces.
// ==============================================================================================================
/* ------------------------------------------------------------------- DXF export */
// Vector linework in real-world GDA2020 MGA coordinates (metres, north up), no aerial. Text heights follow the plan scale.
// DXF skeleton (AutoCAD R2000 ASCII, written by a reference library and trimmed): the fixed sections of the file. '@@' marks where the
// drawing's own linetypes, layers and entities go, and values starting with '@' are filled in.
const DXF_SKEL = "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$ACADMAINTVER\n70\n6\n9\n$DWGCODEPAGE\n3\nANSI_1252\n9\n$MEASUREMENT\n70\n1\n9\n$INSBASE\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$EXTMIN\n10\n@EMINX\n20\n@EMINY\n30\n0\n9\n$EXTMAX\n10\n@EMAXX\n20\n@EMAXY\n30\n0\n9\n$LIMMIN\n10\n0.0\n20\n0.0\n9\n$LIMMAX\n10\n841.0\n20\n594.0\n9\n$ORTHOMODE\n70\n0\n9\n$REGENMODE\n70\n1\n9\n$FILLMODE\n70\n1\n9\n$QTEXTMODE\n70\n0\n9\n$MIRRTEXT\n70\n1\n9\n$LTSCALE\n40\n1.0\n9\n$ATTMODE\n70\n1\n9\n$TEXTSIZE\n40\n2.5\n9\n$TRACEWID\n40\n1.0\n9\n$TEXTSTYLE\n7\nStandard\n9\n$CLAYER\n8\n0\n9\n$CELTYPE\n6\nByLayer\n9\n$CECOLOR\n62\n256\n9\n$CELTSCALE\n40\n1.0\n9\n$DISPSILH\n70\n0\n9\n$DIMSCALE\n40\n1.0\n9\n$DIMASZ\n40\n2.5\n9\n$DIMEXO\n40\n0.625\n9\n$DIMDLI\n40\n3.75\n9\n$DIMRND\n40\n0.0\n9\n$DIMDLE\n40\n0.0\n9\n$DIMEXE\n40\n1.25\n9\n$DIMTP\n40\n0.0\n9\n$DIMTM\n40\n0.0\n9\n$DIMTXT\n40\n2.5\n9\n$DIMCEN\n40\n2.5\n9\n$DIMTSZ\n40\n0.0\n9\n$DIMTOL\n70\n0\n9\n$DIMLIM\n70\n0\n9\n$DIMTIH\n70\n0\n9\n$DIMTOH\n70\n0\n9\n$DIMSE1\n70\n0\n9\n$DIMSE2\n70\n0\n9\n$DIMTAD\n70\n1\n9\n$DIMZIN\n70\n8\n9\n$DIMBLK\n1\n\n9\n$DIMASO\n70\n1\n9\n$DIMSHO\n70\n1\n9\n$DIMPOST\n1\n\n9\n$DIMAPOST\n1\n\n9\n$DIMALT\n70\n0\n9\n$DIMALTD\n70\n3\n9\n$DIMALTF\n40\n0.03937007874\n9\n$DIMLFAC\n40\n1.0\n9\n$DIMTOFL\n70\n1\n9\n$DIMTVP\n40\n0.0\n9\n$DIMTIX\n70\n0\n9\n$DIMSOXD\n70\n0\n9\n$DIMSAH\n70\n0\n9\n$DIMBLK1\n1\n\n9\n$DIMBLK2\n1\n\n9\n$DIMSTYLE\n2\nISO-25\n9\n$DIMCLRD\n70\n0\n9\n$DIMCLRE\n70\n0\n9\n$DIMCLRT\n70\n0\n9\n$DIMTFAC\n40\n1.0\n9\n$DIMGAP\n40\n0.625\n9\n$DIMJUST\n70\n0\n9\n$DIMSD1\n70\n0\n9\n$DIMSD2\n70\n0\n9\n$DIMTOLJ\n70\n0\n9\n$DIMTZIN\n70\n8\n9\n$DIMALTZ\n70\n0\n9\n$DIMALTTZ\n70\n0\n9\n$DIMUPT\n70\n0\n9\n$DIMDEC\n70\n2\n9\n$DIMTDEC\n70\n2\n9\n$DIMALTU\n70\n2\n9\n$DIMALTTD\n70\n3\n9\n$DIMTXSTY\n7\nStandard\n9\n$DIMAUNIT\n70\n0\n9\n$DIMADEC\n70\n0\n9\n$DIMALTRND\n40\n0.0\n9\n$DIMAZIN\n70\n0\n9\n$DIMDSEP\n70\n44\n9\n$DIMATFIT\n70\n3\n9\n$DIMFRAC\n70\n0\n9\n$DIMLDRBLK\n1\n\n9\n$DIMLUNIT\n70\n2\n9\n$DIMLWD\n70\n-2\n9\n$DIMLWE\n70\n-2\n9\n$DIMTMOVE\n70\n0\n9\n$LUNITS\n70\n2\n9\n$LUPREC\n70\n4\n9\n$SKETCHINC\n40\n1.0\n9\n$FILLETRAD\n40\n10.0\n9\n$AUNITS\n70\n0\n9\n$AUPREC\n70\n2\n9\n$MENU\n1\n.\n9\n$ELEVATION\n40\n0.0\n9\n$PELEVATION\n40\n0.0\n9\n$THICKNESS\n40\n0.0\n9\n$LIMCHECK\n70\n0\n9\n$CHAMFERA\n40\n0.0\n9\n$CHAMFERB\n40\n0.0\n9\n$CHAMFERC\n40\n0.0\n9\n$CHAMFERD\n40\n0.0\n9\n$SKPOLY\n70\n0\n9\n$TDCREATE\n40\n2461360.589988426\n9\n$TDUCREATE\n40\n2458532.153996898\n9\n$TDUPDATE\n40\n2461360.589988426\n9\n$TDUUPDATE\n40\n2458532.1544311\n9\n$TDINDWG\n40\n0.0\n9\n$TDUSRTIMER\n40\n0.0\n9\n$USRTIMER\n70\n1\n9\n$ANGBASE\n50\n0.0\n9\n$ANGDIR\n70\n0\n9\n$PDMODE\n70\n0\n9\n$PDSIZE\n40\n0.0\n9\n$PLINEWID\n40\n0.0\n9\n$SPLFRAME\n70\n0\n9\n$SPLINETYPE\n70\n6\n9\n$SPLINESEGS\n70\n8\n9\n$HANDSEED\n5\n@HSEED\n9\n$SURFTAB1\n70\n6\n9\n$SURFTAB2\n70\n6\n9\n$SURFTYPE\n70\n6\n9\n$SURFU\n70\n6\n9\n$SURFV\n70\n6\n9\n$UCSBASE\n2\n\n9\n$UCSNAME\n2\n\n9\n$UCSORG\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$UCSXDIR\n10\n1.0\n20\n0.0\n30\n0.0\n9\n$UCSYDIR\n10\n0.0\n20\n1.0\n30\n0.0\n9\n$UCSORTHOREF\n2\n\n9\n$UCSORTHOVIEW\n70\n0\n9\n$UCSORGTOP\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$UCSORGBOTTOM\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$UCSORGLEFT\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$UCSORGRIGHT\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$UCSORGFRONT\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$UCSORGBACK\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$PUCSBASE\n2\n\n9\n$PUCSNAME\n2\n\n9\n$PUCSORG\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$PUCSXDIR\n10\n1.0\n20\n0.0\n30\n0.0\n9\n$PUCSYDIR\n10\n0.0\n20\n1.0\n30\n0.0\n9\n$PUCSORTHOREF\n2\n\n9\n$PUCSORTHOVIEW\n70\n0\n9\n$PUCSORGTOP\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$PUCSORGBOTTOM\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$PUCSORGLEFT\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$PUCSORGRIGHT\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$PUCSORGFRONT\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$PUCSORGBACK\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$USERI1\n70\n0\n9\n$USERI2\n70\n0\n9\n$USERI3\n70\n0\n9\n$USERI4\n70\n0\n9\n$USERI5\n70\n0\n9\n$USERR1\n40\n0.0\n9\n$USERR2\n40\n0.0\n9\n$USERR3\n40\n0.0\n9\n$USERR4\n40\n0.0\n9\n$USERR5\n40\n0.0\n9\n$WORLDVIEW\n70\n1\n9\n$SHADEDGE\n70\n3\n9\n$SHADEDIF\n70\n70\n9\n$TILEMODE\n70\n0\n9\n$MAXACTVP\n70\n64\n9\n$PINSBASE\n10\n0.0\n20\n0.0\n30\n0.0\n9\n$PLIMCHECK\n70\n0\n9\n$PEXTMIN\n10\n1e+20\n20\n1e+20\n30\n1e+20\n9\n$PEXTMAX\n10\n-1e+20\n20\n-1e+20\n30\n-1e+20\n9\n$PLIMMIN\n10\n0.0\n20\n0.0\n9\n$PLIMMAX\n10\n841.0\n20\n594.0\n9\n$UNITMODE\n70\n0\n9\n$VISRETAIN\n70\n1\n9\n$PLINEGEN\n70\n0\n9\n$PSLTSCALE\n70\n0\n9\n$TREEDEPTH\n70\n3020\n9\n$CMLSTYLE\n2\nStandard\n9\n$CMLJUST\n70\n0\n9\n$CMLSCALE\n40\n20.0\n9\n$PROXYGRAPHICS\n70\n1\n9\n$MEASUREMENT\n70\n1\n9\n$CELWEIGHT\n370\n-1\n9\n$ENDCAPS\n280\n0\n9\n$JOINSTYLE\n280\n0\n9\n$LWDISPLAY\n290\n0\n9\n$INSUNITS\n70\n6\n9\n$HYPERLINKBASE\n1\n\n9\n$STYLESHEET\n1\n\n9\n$XEDIT\n290\n1\n9\n$CEPSNTYPE\n380\n0\n9\n$PSTYLEMODE\n290\n1\n9\n$FINGERPRINTGUID\n2\n{83A92465-1C25-4F30-9D33-59D657E72F5D}\n9\n$VERSIONGUID\n2\n{7128B5D2-F9B6-4B4D-818F-CC5BE759BDE6}\n9\n$EXTNAMES\n290\n1\n9\n$PSVPSCALE\n40\n0.0\n9\n$OLESTARTUP\n290\n0\n0\nENDSEC\n0\nSECTION\n2\nCLASSES\n0\nCLASS\n1\nWIPEOUT\n2\nAcDbWipeout\n3\nWipeOut\n90\n127\n280\n0\n281\n1\n0\nCLASS\n1\nWIPEOUTVARIABLES\n2\nAcDbWipeoutVariables\n3\nWipeOut\n90\n0\n280\n0\n281\n0\n0\nCLASS\n1\nACDBDICTIONARYWDFLT\n2\nAcDbDictionaryWithDefault\n3\nObjectDBX Classes\n90\n0\n280\n0\n281\n0\n0\nCLASS\n1\nSUN\n2\nAcDbSun\n3\nSCENEOE\n90\n1153\n280\n0\n281\n0\n0\nCLASS\n1\nVISUALSTYLE\n2\nAcDbVisualStyle\n3\nObjectDBX Classes\n90\n4095\n280\n0\n281\n0\n0\nCLASS\n1\nMATERIAL\n2\nAcDbMaterial\n3\nObjectDBX Classes\n90\n1153\n280\n0\n281\n0\n0\nCLASS\n1\nSCALE\n2\nAcDbScale\n3\nObjectDBX Classes\n90\n1153\n280\n0\n281\n0\n0\nCLASS\n1\nTABLESTYLE\n2\nAcDbTableStyle\n3\nObjectDBX Classes\n90\n4095\n280\n0\n281\n0\n0\nCLASS\n1\nMLEADERSTYLE\n2\nAcDbMLeaderStyle\n3\nACDB_MLEADERSTYLE_CLASS\n90\n4095\n280\n0\n281\n0\n0\nCLASS\n1\nDICTIONARYVAR\n2\nAcDbDictionaryVar\n3\nObjectDBX Classes\n90\n0\n280\n0\n281\n0\n0\nCLASS\n1\nCELLSTYLEMAP\n2\nAcDbCellStyleMap\n3\nObjectDBX Classes\n90\n1152\n280\n0\n281\n0\n0\nCLASS\n1\nMENTALRAYRENDERSETTINGS\n2\nAcDbMentalRayRenderSettings\n3\nSCENEOE\n90\n1024\n280\n0\n281\n0\n0\nCLASS\n1\nACDBDETAILVIEWSTYLE\n2\nAcDbDetailViewStyle\n3\nObjectDBX Classes\n90\n1025\n280\n0\n281\n0\n0\nCLASS\n1\nACDBSECTIONVIEWSTYLE\n2\nAcDbSectionViewStyle\n3\nObjectDBX Classes\n90\n1025\n280\n0\n281\n0\n0\nCLASS\n1\nRASTERVARIABLES\n2\nAcDbRasterVariables\n3\nISM\n90\n0\n280\n0\n281\n0\n0\nCLASS\n1\nACDBPLACEHOLDER\n2\nAcDbPlaceHolder\n3\nObjectDBX Classes\n90\n0\n280\n0\n281\n0\n0\nCLASS\n1\nLAYOUT\n2\nAcDbLayout\n3\nObjectDBX Classes\n90\n0\n280\n0\n281\n0\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nVPORT\n5\n8\n330\n0\n100\nAcDbSymbolTable\n70\n1\n0\nVPORT\n5\n23\n330\n8\n100\nAcDbSymbolTableRecord\n100\nAcDbViewportTableRecord\n2\n*Active\n70\n0\n10\n0.0\n20\n0.0\n11\n1.0\n21\n1.0\n12\n0.0\n22\n0.0\n13\n0.0\n23\n0.0\n14\n0.5\n24\n0.5\n15\n0.5\n25\n0.5\n16\n0.0\n26\n0.0\n36\n1.0\n17\n0.0\n27\n0.0\n37\n0.0\n40\n1000.0\n41\n1.34\n42\n50.0\n43\n0.0\n44\n0.0\n50\n0.0\n51\n0.0\n71\n0\n72\n1000\n73\n1\n74\n3\n75\n0\n76\n0\n77\n0\n78\n0\n281\n0\n65\n0\n146\n0.0\n0\nENDTAB\n0\nTABLE\n2\nLTYPE\n5\n2\n330\n0\n100\nAcDbSymbolTable\n70\n@NLT\n0\nLTYPE\n5\n24\n330\n2\n100\nAcDbSymbolTableRecord\n100\nAcDbLinetypeTableRecord\n2\nByBlock\n70\n0\n3\n\n72\n65\n73\n0\n40\n0.0\n0\nLTYPE\n5\n25\n330\n2\n100\nAcDbSymbolTableRecord\n100\nAcDbLinetypeTableRecord\n2\nByLayer\n70\n0\n3\n\n72\n65\n73\n0\n40\n0.0\n0\nLTYPE\n5\n26\n330\n2\n100\nAcDbSymbolTableRecord\n100\nAcDbLinetypeTableRecord\n2\nContinuous\n70\n0\n3\n\n72\n65\n73\n0\n40\n0.0\n@@\nLTYPES\n0\nENDTAB\n0\nTABLE\n2\nLAYER\n5\n1\n330\n0\n100\nAcDbSymbolTable\n70\n@NLAY\n0\nLAYER\n5\n27\n330\n1\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n2\n0\n70\n0\n62\n7\n6\nContinuous\n370\n-3\n390\n13\n0\nLAYER\n5\n28\n330\n1\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n2\nDefpoints\n70\n0\n62\n7\n6\nContinuous\n290\n0\n370\n-3\n390\n13\n@@\nLAYERS\n0\nENDTAB\n0\nTABLE\n2\nSTYLE\n5\n5\n330\n0\n100\nAcDbSymbolTable\n70\n4\n0\nSTYLE\n5\n29\n330\n5\n100\nAcDbSymbolTableRecord\n100\nAcDbTextStyleTableRecord\n2\nStandard\n70\n0\n40\n0.0\n41\n1.0\n50\n0.0\n71\n0\n42\n2.5\n3\narialn.ttf\n4\n\n1001\nACAD\n1000\nArial Narrow\n1071\n34\n0\nSTYLE\n5\nF8\n330\n5\n100\nAcDbSymbolTableRecord\n100\nAcDbTextStyleTableRecord\n2\nTB-TEXT\n70\n0\n40\n0.0\n41\n1.0\n50\n0.0\n71\n0\n42\n2.5\n3\narialn.ttf\n4\n\n1001\nACAD\n1000\nArial Narrow\n1071\n34\n0\nSTYLE\n5\nF9\n330\n5\n100\nAcDbSymbolTableRecord\n100\nAcDbTextStyleTableRecord\n2\nTB-TEXT-BOLD\n70\n0\n40\n0.0\n41\n1.0\n50\n0.0\n71\n0\n42\n2.5\n3\narialn.ttf\n4\n\n1001\nACAD\n1000\nArial Narrow\n1071\n33554466\n0\nSTYLE\n5\nFA\n330\n5\n100\nAcDbSymbolTableRecord\n100\nAcDbTextStyleTableRecord\n2\nKERB-TICK\n70\n0\n40\n0.0\n41\n1.0\n50\n0.0\n71\n0\n42\n2.5\n3\narial.ttf\n4\n\n1001\nACAD\n1000\nArial\n1071\n34\n0\nENDTAB\n0\nTABLE\n2\nVIEW\n5\n7\n330\n0\n100\nAcDbSymbolTable\n70\n0\n0\nENDTAB\n0\nTABLE\n2\nUCS\n5\n6\n330\n0\n100\nAcDbSymbolTable\n70\n0\n0\nENDTAB\n0\nTABLE\n2\nAPPID\n5\n3\n330\n0\n100\nAcDbSymbolTable\n70\n2\n0\nAPPID\n5\n2A\n330\n3\n100\nAcDbSymbolTableRecord\n100\nAcDbRegAppTableRecord\n2\nACAD\n70\n0\n0\nAPPID\n5\n2F\n330\n3\n100\nAcDbSymbolTableRecord\n100\nAcDbRegAppTableRecord\n2\nHATCHBACKGROUNDCOLOR\n70\n0\n0\nENDTAB\n0\nTABLE\n2\nDIMSTYLE\n5\n4\n330\n0\n100\nAcDbSymbolTable\n70\n1\n100\nAcDbDimStyleTable\n0\nDIMSTYLE\n105\n2B\n330\n4\n100\nAcDbSymbolTableRecord\n100\nAcDbDimStyleTableRecord\n2\nStandard\n70\n0\n3\n\n4\n\n40\n1.0\n41\n2.5\n42\n0.625\n43\n3.75\n44\n1.25\n45\n0.0\n46\n0.0\n47\n0.0\n48\n0.0\n140\n2.5\n141\n2.5\n142\n0.0\n143\n0.03937007874\n144\n1.0\n145\n0.0\n146\n1.0\n147\n0.625\n148\n0.0\n71\n0\n72\n0\n73\n0\n74\n0\n75\n0\n76\n0\n77\n1\n78\n8\n79\n3\n170\n0\n171\n3\n172\n1\n173\n0\n174\n0\n175\n0\n176\n0\n177\n0\n178\n0\n179\n2\n271\n2\n272\n2\n273\n2\n274\n3\n275\n0\n276\n0\n277\n2\n278\n44\n279\n0\n280\n0\n281\n0\n282\n0\n283\n0\n284\n8\n285\n0\n286\n0\n288\n0\n289\n3\n371\n-2\n372\n-2\n0\nENDTAB\n0\nTABLE\n2\nBLOCK_RECORD\n5\n9\n330\n0\n100\nAcDbSymbolTable\n70\n2\n0\nBLOCK_RECORD\n5\n17\n330\n9\n100\nAcDbSymbolTableRecord\n100\nAcDbBlockTableRecord\n2\n*Model_Space\n340\n1A\n0\nBLOCK_RECORD\n5\n1B\n330\n9\n100\nAcDbSymbolTableRecord\n100\nAcDbBlockTableRecord\n2\n*Paper_Space\n340\n1E\n0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nBLOCKS\n0\nBLOCK\n5\n18\n330\n17\n100\nAcDbEntity\n8\n0\n100\nAcDbBlockBegin\n2\n*Model_Space\n70\n0\n10\n0.0\n20\n0.0\n30\n0.0\n3\n*Model_Space\n1\n\n0\nENDBLK\n5\n19\n330\n17\n100\nAcDbEntity\n8\n0\n100\nAcDbBlockEnd\n0\nBLOCK\n5\n1C\n330\n1B\n100\nAcDbEntity\n8\n0\n100\nAcDbBlockBegin\n2\n*Paper_Space\n70\n0\n10\n0.0\n20\n0.0\n30\n0.0\n3\n*Paper_Space\n1\n\n0\nENDBLK\n5\n1D\n330\n1B\n100\nAcDbEntity\n8\n0\n100\nAcDbBlockEnd\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n@@\nENTITIES\n0\nENDSEC\n0\nSECTION\n2\nOBJECTS\n0\nDICTIONARY\n5\nA\n330\n0\n100\nAcDbDictionary\n281\n1\n3\nACAD_COLOR\n350\nB\n3\nACAD_WIPEOUT_VARS\n350\n@WIPEVARS\n3\nACAD_GROUP\n350\nC\n3\nACAD_LAYOUT\n350\nD\n3\nACAD_MATERIAL\n350\nE\n3\nACAD_MLEADERSTYLE\n350\nF\n3\nACAD_MLINESTYLE\n350\n10\n3\nACAD_PLOTSETTINGS\n350\n11\n3\nACAD_PLOTSTYLENAME\n350\n12\n3\nACAD_SCALELIST\n350\n14\n3\nACAD_TABLESTYLE\n350\n15\n3\nACAD_VISUALSTYLE\n350\n16\n0\nDICTIONARY\n5\nB\n330\nA\n100\nAcDbDictionary\n281\n1\n0\nDICTIONARY\n5\nC\n330\nA\n100\nAcDbDictionary\n281\n1\n0\nDICTIONARY\n5\nD\n330\nA\n100\nAcDbDictionary\n281\n1\n3\nModel\n350\n1A\n3\nLayout1\n350\n1E\n0\nDICTIONARY\n5\nE\n330\nA\n100\nAcDbDictionary\n281\n1\n3\nByBlock\n350\n1F\n3\nByLayer\n350\n20\n3\nGlobal\n350\n21\n0\nDICTIONARY\n5\nF\n330\nA\n100\nAcDbDictionary\n281\n1\n3\nStandard\n350\n2C\n0\nDICTIONARY\n5\n10\n330\nA\n100\nAcDbDictionary\n281\n1\n3\nStandard\n350\n22\n0\nDICTIONARY\n5\n11\n330\nA\n100\nAcDbDictionary\n281\n1\n0\nACDBDICTIONARYWDFLT\n5\n12\n330\nA\n100\nAcDbDictionary\n281\n1\n3\nNormal\n350\n13\n100\nAcDbDictionaryWithDefault\n340\n13\n0\nACDBPLACEHOLDER\n5\n13\n330\n12\n0\nDICTIONARY\n5\n14\n330\nA\n100\nAcDbDictionary\n281\n1\n0\nDICTIONARY\n5\n15\n330\nA\n100\nAcDbDictionary\n281\n1\n0\nDICTIONARY\n5\n16\n330\nA\n100\nAcDbDictionary\n281\n1\n0\nLAYOUT\n5\n1A\n330\nD\n100\nAcDbPlotSettings\n1\n\n4\nISO_A1_(841.00_x_594.00_MM)\n6\n\n40\n7.5\n41\n20.0\n42\n7.5\n43\n20.0\n44\n841.0\n45\n594.0\n46\n0.0\n47\n0.0\n48\n0.0\n49\n0.0\n140\n0.0\n141\n0.0\n142\n1.0\n143\n1.0\n70\n1024\n72\n1\n73\n0\n74\n5\n7\n\n75\n16\n76\n0\n77\n2\n78\n300\n147\n1.0\n148\n0.0\n149\n0.0\n100\nAcDbLayout\n1\nModel\n70\n1\n71\n0\n10\n0.0\n20\n0.0\n11\n841.0\n21\n594.0\n12\n0.0\n22\n0.0\n32\n0.0\n14\n1e+20\n24\n1e+20\n34\n1e+20\n15\n-1e+20\n25\n-1e+20\n35\n-1e+20\n146\n0.0\n13\n0.0\n23\n0.0\n33\n0.0\n16\n1.0\n26\n0.0\n36\n0.0\n17\n0.0\n27\n1.0\n37\n0.0\n76\n1\n330\n17\n0\nLAYOUT\n5\n1E\n330\nD\n100\nAcDbPlotSettings\n1\n\n4\nISO_A1_(841.00_x_594.00_MM)\n6\n\n40\n7.5\n41\n20.0\n42\n7.5\n43\n20.0\n44\n841.0\n45\n594.0\n46\n0.0\n47\n0.0\n48\n0.0\n49\n0.0\n140\n0.0\n141\n0.0\n142\n1.0\n143\n1.0\n70\n0\n72\n1\n73\n0\n74\n5\n7\n\n75\n16\n76\n0\n77\n2\n78\n300\n147\n1.0\n148\n0.0\n149\n0.0\n100\nAcDbLayout\n1\nLayout1\n70\n1\n71\n1\n10\n0.0\n20\n0.0\n11\n841.0\n21\n594.0\n12\n0.0\n22\n0.0\n32\n0.0\n14\n1e+20\n24\n1e+20\n34\n1e+20\n15\n-1e+20\n25\n-1e+20\n35\n-1e+20\n146\n0.0\n13\n0.0\n23\n0.0\n33\n0.0\n16\n1.0\n26\n0.0\n36\n0.0\n17\n0.0\n27\n1.0\n37\n0.0\n76\n1\n330\n1B\n331\n@VPMAIN\n0\nMATERIAL\n5\n1F\n102\n{ACAD_REACTORS\n330\nE\n102\n}\n330\nE\n100\nAcDbMaterial\n1\nByBlock\n2\n\n70\n0\n40\n1.0\n71\n1\n41\n1.0\n91\n-1023410177\n42\n1.0\n72\n1\n3\n\n73\n1\n74\n1\n75\n1\n44\n0.5\n73\n0\n45\n1.0\n46\n1.0\n77\n1\n4\n\n78\n1\n79\n1\n170\n1\n48\n1.0\n171\n1\n6\n\n172\n1\n173\n1\n174\n1\n140\n1.0\n141\n1.0\n175\n1\n7\n\n176\n1\n177\n1\n178\n1\n143\n1.0\n179\n1\n8\n\n270\n1\n271\n1\n272\n1\n145\n1.0\n146\n1.0\n273\n1\n9\n\n274\n1\n275\n1\n276\n1\n42\n1.0\n72\n1\n3\n\n73\n1\n74\n1\n75\n1\n94\n63\n0\nMATERIAL\n5\n20\n102\n{ACAD_REACTORS\n330\nE\n102\n}\n330\nE\n100\nAcDbMaterial\n1\nByLayer\n2\n\n70\n0\n40\n1.0\n71\n1\n41\n1.0\n91\n-1023410177\n42\n1.0\n72\n1\n3\n\n73\n1\n74\n1\n75\n1\n44\n0.5\n73\n0\n45\n1.0\n46\n1.0\n77\n1\n4\n\n78\n1\n79\n1\n170\n1\n48\n1.0\n171\n1\n6\n\n172\n1\n173\n1\n174\n1\n140\n1.0\n141\n1.0\n175\n1\n7\n\n176\n1\n177\n1\n178\n1\n143\n1.0\n179\n1\n8\n\n270\n1\n271\n1\n272\n1\n145\n1.0\n146\n1.0\n273\n1\n9\n\n274\n1\n275\n1\n276\n1\n42\n1.0\n72\n1\n3\n\n73\n1\n74\n1\n75\n1\n94\n63\n0\nMATERIAL\n5\n21\n102\n{ACAD_REACTORS\n330\nE\n102\n}\n330\nE\n100\nAcDbMaterial\n1\nGlobal\n2\n\n70\n0\n40\n1.0\n71\n1\n41\n1.0\n91\n-1023410177\n42\n1.0\n72\n1\n3\n\n73\n1\n74\n1\n75\n1\n44\n0.5\n73\n0\n45\n1.0\n46\n1.0\n77\n1\n4\n\n78\n1\n79\n1\n170\n1\n48\n1.0\n171\n1\n6\n\n172\n1\n173\n1\n174\n1\n140\n1.0\n141\n1.0\n175\n1\n7\n\n176\n1\n177\n1\n178\n1\n143\n1.0\n179\n1\n8\n\n270\n1\n271\n1\n272\n1\n145\n1.0\n146\n1.0\n273\n1\n9\n\n274\n1\n275\n1\n276\n1\n42\n1.0\n72\n1\n3\n\n73\n1\n74\n1\n75\n1\n94\n63\n0\nMLINESTYLE\n5\n22\n102\n{ACAD_REACTORS\n330\n10\n102\n}\n330\n10\n100\nAcDbMlineStyle\n2\nStandard\n70\n0\n3\n\n62\n256\n51\n90.0\n52\n90.0\n71\n2\n49\n0.5\n62\n256\n6\nBYLAYER\n49\n-0.5\n62\n256\n6\nBYLAYER\n0\nMLEADERSTYLE\n5\n2C\n102\n{ACAD_REACTORS\n330\nF\n102\n}\n330\nF\n100\nAcDbMLeaderStyle\n179\n2\n170\n2\n171\n1\n172\n0\n90\n2\n40\n0.0\n41\n0.0\n173\n1\n91\n-1056964608\n92\n-2\n290\n1\n42\n2.0\n291\n1\n43\n8.0\n3\nStandard\n44\n4.0\n300\n\n342\n29\n174\n1\n175\n1\n176\n0\n178\n1\n93\n-1056964608\n45\n4.0\n292\n0\n297\n0\n46\n4.0\n94\n-1056964608\n47\n1.0\n49\n1.0\n140\n1.0\n294\n1\n141\n0.0\n177\n0\n142\n1.0\n295\n0\n296\n0\n143\n3.75\n271\n0\n272\n9\n273\n9\n0\nWIPEOUTVARIABLES\n5\n@WIPEVARS\n102\n{ACAD_REACTORS\n330\nA\n102\n}\n330\nA\n100\nAcDbWipeoutVariables\n70\n0\n0\nENDSEC";

const DXF_LW = [0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106, 120, 140, 158, 200, 211];   // the only lineweights AutoCAD accepts
const snapLw = v => { v = +v; if (!(v > 0)) return 0; let b = DXF_LW[1]; for (const w of DXF_LW) if (w > 0 && Math.abs(w - v) < Math.abs(b - v)) b = w; return b; };
function dxfAscii(s) { return String(s).replace(/[^\x20-\x7e]/g, c => '\\U+' + ('0000' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-4)); }

// Delaunay triangulation (Bowyer-Watson) of [x, y] points; returns index triples
function delaunay(P) {
  const n = P.length; let minx = 1e18, miny = 1e18, maxx = -1e18, maxy = -1e18;
  for (const p of P) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
  const d = Math.max(maxx - minx, maxy - miny) || 1, mx = (minx + maxx) / 2, my = (miny + maxy) / 2;
  const pts = P.map(p => [p[0], p[1]]).concat([[mx - 20 * d, my - d], [mx, my + 20 * d], [mx + 20 * d, my - d]]);
  const mk = (a, b, c) => {
    const A = pts[a], B = pts[b], C = pts[c], ax = A[0], ay = A[1], bx = B[0] - ax, by = B[1] - ay, cx = C[0] - ax, cy = C[1] - ay, dd = 2 * (bx * cy - by * cx);
    if (Math.abs(dd) < 1e-12) return { a, b, c, x: 0, y: 0, r2: Infinity };
    const b2 = bx * bx + by * by, c2 = cx * cx + cy * cy, ux = (cy * b2 - by * c2) / dd, uy = (bx * c2 - cx * b2) / dd;
    return { a, b, c, x: ux + ax, y: uy + ay, r2: ux * ux + uy * uy };
  };
  let tris = [mk(n, n + 1, n + 2)];
  for (let i = 0; i < n; i++) {
    const p = pts[i], keep = [], edges = new Map();
    for (const t of tris) {
      const dx = p[0] - t.x, dy = p[1] - t.y;
      if (dx * dx + dy * dy < t.r2 * (1 - 1e-12)) for (const [u, v] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) { const key = u < v ? u + ',' + v : v + ',' + u, e = edges.get(key); if (e) e.n++; else edges.set(key, { u, v, n: 1 }); }
      else keep.push(t);
    }
    for (const e of edges.values()) if (e.n === 1) keep.push(mk(e.u, e.v, i));
    tris = keep;
  }
  return tris.filter(t => t.a < n && t.b < n && t.c < n).map(t => [t.a, t.b, t.c]);
}
// crude existing-ground mesh from the open-data contours: contour lines resampled to points, triangulated, over a window twice the width and depth of the site
function surfaceTriangles(model) {
  let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18;
  for (const r of model.subject.rings) for (const q of r) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = Math.max(x1 - x0, 15), hh = Math.max(y1 - y0, 15), R = { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
  let step = Math.min(6, Math.max(1.5, Math.hypot(2 * hw, 2 * hh) / 28)), P = [];
  for (let tries = 0; tries < 4; tries++, step *= 1.6) {
    const seen = new Set(); P = [];
    const add = (x, y, z) => { const key = Math.round(x * 100) + ',' + Math.round(y * 100); if (seen.has(key)) return; seen.add(key); P.push([x, y, z]); };
    for (const ft of model.cont.feats) {
      const z = ft.attributes.elevation_m; if (z == null) continue;
      for (const path of ft.geometry.paths || []) for (const piece of clipLine(path.map(q => [q[0], q[1]]), R)) {
        for (let i = 0; i < piece.length - 1; i++) {
          const dx = piece[i + 1][0] - piece[i][0], dy = piece[i + 1][1] - piece[i][1], m = Math.max(1, Math.ceil(Math.hypot(dx, dy) / step));
          for (let k = 0; k < m; k++) add(piece[i][0] + dx * k / m, piece[i][1] + dy * k / m, z);
        }
        add(piece[piece.length - 1][0], piece[piece.length - 1][1], z);
      }
    }
    if (P.length <= 2500) break;
  }
  for (const fx of [0, 0.25, 0.5, 0.75, 1]) for (const fy of [0, 0.25, 0.5, 0.75, 1]) {   // window edge points, so the mesh reaches the edge
    if (fx > 0 && fx < 1 && fy > 0 && fy < 1) continue;
    const x = R.x0 + (R.x1 - R.x0) * fx, y = R.y0 + (R.y1 - R.y0) * fy, z = levelAt(model, x, y);
    if (z != null && !P.some(p => Math.hypot(p[0] - x, p[1] - y) < step * 0.6)) P.push([x, y, z]);
  }
  if (P.length < 3) return [];
  const rel = P.map(p => [p[0] - cx, p[1] - cy]), out = [];
  for (const [a, b, c] of delaunay(rel)) {
    const A = P[a], B = P[b], C = P[c], gx = (A[0] + B[0] + C[0]) / 3, gy = (A[1] + B[1] + C[1]) / 3;
    if (gx < R.x0 || gx > R.x1 || gy < R.y0 || gy > R.y1) continue;
    if (Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) < 0.02) continue;   // slivers
    out.push([A, B, C]);
  }
  return out;
}

// outline of a rectangular window (paper mm, [x0, y0, x1, y1]) with boxes cut out of it, as ONE closed outline (for a clipped viewport).
// Boxes within 25 mm of a window edge are extended out to that edge, so they become notches rather than holes; null if there is nothing to cut.
function viewportClip(win, obst) {
  const ob = [];
  for (const q of obst) {
    let a = Math.max(q[0], win[0]), b = Math.max(q[1], win[1]), c = Math.min(q[2], win[2]), d = Math.min(q[3], win[3]);
    if (a >= c || b >= d) continue;
    if (a - win[0] <= 25) a = win[0]; if (win[2] - c <= 25) c = win[2]; if (b - win[1] <= 25) b = win[1]; if (win[3] - d <= 25) d = win[3];
    ob.push([a, b, c, d]);
  }
  if (!ob.length) return null;
  const uq = v => [...new Set(v.map(x => +x.toFixed(4)))].sort((p, q) => p - q);
  const xs = uq([win[0], win[2], ...ob.flatMap(q => [q[0], q[2]])]), ys = uq([win[1], win[3], ...ob.flatMap(q => [q[1], q[3]])]), nx = xs.length - 1, ny = ys.length - 1;
  const inn = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && !ob.some(q => xs[i] >= q[0] - 1e-6 && xs[i + 1] <= q[2] + 1e-6 && ys[j] >= q[1] - 1e-6 && ys[j + 1] <= q[3] + 1e-6);
  const nxt = new Map(), add = (a, b, c, d) => { const k = a + ',' + b; if (!nxt.has(k)) nxt.set(k, []); nxt.get(k).push([c, d]); };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (inn(i, j)) {   // edges with the open cell on the left (counter-clockwise)
    if (!inn(i, j - 1)) add(i, j, i + 1, j); if (!inn(i + 1, j)) add(i + 1, j, i + 1, j + 1);
    if (!inn(i, j + 1)) add(i + 1, j + 1, i, j + 1); if (!inn(i - 1, j)) add(i, j + 1, i, j);
  }
  let best = null;
  for (const k0 of [...nxt.keys()]) {
    if (!nxt.get(k0).length) continue;
    const loop = []; let k = k0, guard = 0;
    while (nxt.has(k) && nxt.get(k).length && guard++ < 10000) { const [i, j] = k.split(',').map(Number), e = nxt.get(k).shift(); loop.push([xs[i], ys[j]]); k = e[0] + ',' + e[1]; if (k === k0) break; }
    if (!best || loop.length > best.length) best = loop;
  }
  if (!best || best.length < 4) return null;
  return best.filter((p, i) => { const a = best[(i + best.length - 1) % best.length], b = best[(i + 1) % best.length]; return (b[0] - p[0]) * (p[1] - a[1]) - (b[1] - p[1]) * (p[0] - a[0]) !== 0; });   // drop collinear points
}
/* ---- the proposed stormwater network in 3D, for the DXF: invert strings and ACIS solids of the pits and pipes
   Pits are hollow, open-topped chambers (100 mm walls, 150 mm for a manhole, a 150 mm base) from the surface level down to just below the lowest pipe,
   with each pipe's bore cut through the wall; a headwall is a wall with wings that the pipe passes through. Pipes are hollow tubes (32 flat sides, the
   outside diameter by material) on their inverts, running to the outside faces of the pit walls. Each solid is a block inserted at its own point,
   so the ACIS numbers stay small. */
const RCP_OD_MM = { 225: 284, 300: 362, 375: 445, 450: 534, 525: 616, 600: 698, 675: 781, 750: 864, 825: 946, 900: 1029, 1050: 1194, 1200: 1359, 1350: 1524, 1500: 1689, 1800: 2026 };   // AS/NZS 4058 RCP outside diameters (typical, class 2-4)
const PIPE_OD_K = { uPVC: 1.08, HDPE: 1.15, PP: 1.15, GRP: 1.05, DICL: 1.1, CSP: 1.03 };   // outside diameter / nominal diameter, typical
function pipeSect(q) {   // n sides, bore and outside radii to the corners (m), angle of the first corner from straight up, height of the centre above the invert
  const mat = q.mat || 'RCP', D = (+q.dia || 375) / 1000;
  if (mat === 'RCBC') { const t = Math.max(0.1, 0.08 * D + 0.05); return { n: 4, ri: D / Math.SQRT2, ro: (D + 2 * t) / Math.SQRT2, ph: Math.PI / 4, hb: D / 2, t }; }   // a box culvert: square, the floor on the invert
  let od;
  if (mat === 'RCP' || mat === 'FRC') {
    const dn = D * 1000, ks = Object.keys(RCP_OD_MM).map(Number), lo = ks.filter(k => k <= dn).pop(), hi = ks.find(k => k >= dn);
    od = (lo && hi ? (lo === hi ? RCP_OD_MM[lo] : RCP_OD_MM[lo] + (RCP_OD_MM[hi] - RCP_OD_MM[lo]) * (dn - lo) / (hi - lo)) : dn * (dn < 225 ? 1.26 : 1.125)) / 1000;
    if (mat === 'FRC') od = D + (od - D) * 0.6;
  } else od = D * (PIPE_OD_K[mat] || 1.1);
  od = Math.max(od, D + 0.012);
  return { n: 32, ri: D / 2, ro: od / 2, ph: Math.PI, hb: D / 2, t: (od - D) / 2 };   // a corner on the invert
}
function drn3D(drn) {
  const pits = (drn && drn.pits) || [], pipes = (drn && drn.pipes) || [], byId = new Map(pits.map(p => [p.id, p])), out = { strings: [], solids: [] };
  const fin = v => v != null && v !== '' && isFinite(+v);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => scl(a, 1 / len(a));
  const r3 = v => Math.round(v * 1000) / 1000;
  // ---- invert strings: from the top of each line down to the outlet, or to the pit where it joins a line already written (a vertical step where the inverts drop at a pit)
  const outOf = new Map(); for (const q of pipes) if (!outOf.has(q.us)) outOf.set(q.us, q);
  const hasIn = new Set(pipes.map(q => q.ds)), done = new Set();
  const downLen = id => { let L = 0; const seen = new Set(); for (let q = outOf.get(id); q && !seen.has(q); q = outOf.get(q.ds)) { seen.add(q); const a = byId.get(q.us), b = byId.get(q.ds); if (a && b) L += Math.hypot(b.x - a.x, b.y - a.y); } return L; };
  const walk = q0 => { let cur = []; const flush = () => { if (cur.length > 1) out.strings.push(cur); cur = []; };
    for (let q = q0; q && !done.has(q); q = outOf.get(q.ds)) {
      done.add(q); const a = byId.get(q.us), b = byId.get(q.ds);
      if (!a || !b || !fin(q.usIL) || !fin(q.dsIL)) { flush(); continue; }
      const last = cur[cur.length - 1];
      if (!last || Math.abs(last[0] - a.x) > 1e-6 || Math.abs(last[1] - a.y) > 1e-6) { flush(); cur.push([a.x, a.y, +q.usIL]); }
      else if (Math.abs(last[2] - q.usIL) > 5e-4) cur.push([a.x, a.y, +q.usIL]);
      cur.push([b.x, b.y, +q.dsIL]);
    }
    flush(); };
  for (const t of pits.filter(p => outOf.has(p.id) && !hasIn.has(p.id)).sort((x, y) => ((+x.line || 1e6) - (+y.line || 1e6)) || downLen(y.id) - downLen(x.id))) walk(outOf.get(t.id));   // line 1 first
  for (const q of pipes) if (!done.has(q)) walk(q);   // (anything not reached from a top pit: a loop, or a pit's second outgoing pipe)
  // ---- pipe axes: a straight line between the pit centres, the centre of the bore its height above the inverts
  const P = [];
  for (const q of pipes) {
    const a = byId.get(q.us), b = byId.get(q.ds); if (!a || !b || !fin(q.usIL) || !fin(q.dsIL)) continue;
    const s = pipeSect(q), A = [a.x, a.y, +q.usIL + s.hb], B = [b.x, b.y, +q.dsIL + s.hb], L = len(sub(B, A)); if (!(L > 0.3) || Math.hypot(b.x - a.x, b.y - a.y) < 0.3) continue;
    const d = scl(sub(B, A), 1 / L), u = nrm(sub([0, 0, 1], scl(d, d[2]))), v = crs(d, u), dp = Math.hypot(d[0], d[1]);
    P.push({ q, a, b, s, A, B, d, u, v, dp: [d[0] / dp, d[1] / dp], ends: [null, null] });
  }
  const radial = (pp, phi) => add(scl(pp.u, Math.cos(phi)), scl(pp.v, Math.sin(phi)));
  const phiOf = (pp, k) => pp.s.ph + 2 * Math.PI * k / pp.s.n;
  const sec = (pp, r, pl) => {   // the pipe's n-gon of radius r where it meets plane pl: points, and the distance along the axis of each
    const pts = [], ts = [], den = dot(pl.n, pp.d); if (Math.abs(den) < 1e-6) return null;
    for (let k = 0; k < pp.s.n; k++) { const X0 = add(pp.A, scl(radial(pp, phiOf(pp, k)), r)), t = dot(pl.n, sub(pl.p, X0)) / den; ts.push(t); pts.push(add(X0, scl(pp.d, t))); }
    return { pts, ts };
  };
  const midN = pp => { const R = []; for (let k = 0; k < pp.s.n; k++) R.push(radial(pp, phiOf(pp, k + 0.5))); return R; };   // each flat side's outward direction
  // ---- the pits: plan rings (CCW), each pipe's end plane at the pit, and the holes through the walls
  const ccw = r => { let A = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; A += p[0] * q[1] - q[0] * p[1]; } return A < 0 ? r.slice().reverse() : r; };
  const rayHits = (ring, c, dir) => { const hits = []; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], ex = b[0] - a[0], ey = b[1] - a[1], den = dir[0] * ey - dir[1] * ex; if (Math.abs(den) < 1e-12) continue; const wx = a[0] - c[0], wy = a[1] - c[1], t = (wx * ey - wy * ex) / den, s = (wx * dir[1] - wy * dir[0]) / den; if (t > -1e-7 && s >= -1e-9 && s <= 1 + 1e-9) hits.push({ e: i, t }); } return hits.sort((x, y) => x.t - y.t); };
  const edgePlane = (ring, e) => { const a = ring[e], b = ring[(e + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return { n: [(b[1] - a[1]) / L, -(b[0] - a[0]) / L, 0], p: [a[0], a[1], 0] }; };   // outward, for a CCW ring
  const faceBox = (ring, e, pts) => { const a = ring[e], b = ring[(e + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; let s0 = Infinity, s1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of pts) { const s = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy; s0 = Math.min(s0, s); s1 = Math.max(s1, s); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); } return { L, s0, s1, z0, z1 }; };
  const circRing = (cx, cy, R, cuts) => {   // a 48-sided circle with a flat across each cut ([angle, half width])
    const arcs = cuts.map(([th, w]) => { const h = Math.asin(w / R); return [th - h, th + h]; }), TAU = 2 * Math.PI, inArc = (a, lo, hi) => ((a - lo) % TAU + TAU) % TAU <= hi - lo;
    const A = []; for (let k = 0; k < 48; k++) { const a = TAU * k / 48; if (!arcs.some(([lo, hi]) => inArc(a, lo - 0.035, hi + 0.035))) A.push(a); }
    for (const [lo, hi] of arcs) A.push(lo, hi);
    return A.map(a => ((a % TAU) + TAU) % TAU).sort((x, y) => x - y).map(a => [cx + R * Math.cos(a), cy + R * Math.sin(a)]);
  };
  const at = new Map(); for (const pp of P) for (const k of [0, 1]) { const p = k ? pp.b : pp.a; if (!at.has(p.id)) at.set(p.id, []); at.get(p.id).push({ pp, k, dir: k ? [-pp.dp[0], -pp.dp[1]] : pp.dp }); }
  const perp = (p, dir) => ({ n: [dir[0], dir[1], 0], p: [p.x, p.y, 0] });
  for (const p of pits) {
    const ends = at.get(p.id); if (!ends) continue;
    const t = pitType(p.type).k, ft = pitFoot(p), q0 = pipes.find(q => q.us === p.id) || pipes.find(q => q.ds === p.id), nb = q0 ? byId.get(q0.us === p.id ? q0.ds : q0.us) : null;
    const an = (nb ? Math.atan2(nb.y - p.y, nb.x - p.x) : 0) - (+p.rot || 0) * Math.PI / 180, c = Math.cos(an), sn = Math.sin(an), W = q => [p.x + q[0] * c - q[1] * sn, p.y + q[0] * sn + q[1] * c];
    const setEnd = (e, pl) => { e.pp.ends[e.k] = pl; };
    if (t === 'ND' || ft.dot) {   // a node / bend: pipes meet on the plane halfway between their directions (a mitre), otherwise square
      const inn = ends.filter(e => e.k === 1), oo = ends.filter(e => e.k === 0);
      if (inn.length === 1 && oo.length === 1) { const m = [inn[0].pp.dp[0] + oo[0].pp.dp[0], inn[0].pp.dp[1] + oo[0].pp.dp[1]], ml = Math.hypot(m[0], m[1]); if (ml > 0.3) { const pl = perp(p, [m[0] / ml, m[1] / ml]); setEnd(inn[0], pl); setEnd(oo[0], pl); continue; } }
      for (const e of ends) setEnd(e, perp(p, e.dir)); continue;
    }
    const holes = [], dia = (q0 || {}).dia;
    if (t === 'HW') {   // a headwall: the wall across the pipe with splayed wings; the pipe passes through and ends flush with its face
      const w = Math.max(1.2, (dia || 375) / 1000 + 0.9), lw = 0.65 * w, sp = 0.9 * lw, tw = 0.2, Q = [[-lw, -(w / 2 + sp)], [0, -w / 2], [0, w / 2], [-lw, w / 2 + sp]];
      const off = i => { const a = Q[i], b = Q[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L * tw, -(b[0] - a[0]) / L * tw]; return [[a[0] + n[0], a[1] + n[1]], [b[0] - a[0], b[1] - a[1]]]; };
      const meet = (l1, l2) => { const [p1, r1] = l1, [p2, r2] = l2, den = r1[0] * r2[1] - r1[1] * r2[0], tt = ((p2[0] - p1[0]) * r2[1] - (p2[1] - p1[1]) * r2[0]) / den; return [p1[0] + r1[0] * tt, p1[1] + r1[1] * tt]; };
      const o0 = off(0), o1 = off(1), o2 = off(2), O = ccw([Q[0], Q[1], Q[2], Q[3], [Q[3][0] + o2[0][0] - Q[2][0], Q[3][1] + o2[0][1] - Q[2][1]], meet(o1, o2), meet(o0, o1), o0[0]].map(W));
      let zb = Infinity, zt = -Infinity;
      for (const e of ends) {
        const h = rayHits(O, [p.x, p.y], e.dir); if (h.length < 2) { setEnd(e, perp(p, e.dir)); continue; }
        const pf = edgePlane(O, h[0].e), pb = edgePlane(O, h[1].e), il = e.k ? +e.pp.q.dsIL : +e.pp.q.usIL;
        if (Math.abs(pf.n[0] * e.dir[0] + pf.n[1] * e.dir[1]) < 0.25 || Math.abs(dot(pf.n, pb.n)) < 0.999) { setEnd(e, perp(p, e.dir)); zb = Math.min(zb, il - e.pp.s.t - 0.3); zt = Math.max(zt, il + 2 * e.pp.s.hb + e.pp.s.t + 0.3); continue; }
        setEnd(e, pf); const s1 = sec(e.pp, e.pp.s.ro, pf), s2 = sec(e.pp, e.pp.s.ro, pb); if (!s1 || !s2) continue;
        holes.push({ e, f1: ['O', h[0].e], f2: ['O', h[1].e], p1: s1.pts, p2: s2.pts });
        for (const q of s1.pts.concat(s2.pts)) { zb = Math.min(zb, q[2] - 0.3); zt = Math.max(zt, q[2] + 0.3); }
      }
      if (isFinite(zb) && zt > zb + 0.3) { const ok = holes.filter(hh => [hh.f1, hh.f2].every(([, ei], j) => { const b = faceBox(O, ei, j ? hh.p2 : hh.p1); return b.s0 > 0.02 && b.s1 < b.L - 0.02 && b.z0 > zb + 0.02 && b.z1 < zt - 0.02; }));
        out.solids.push({ kind: 'pit', name: 'PIT_' + (p.name || p.id), org: [r3(p.x), r3(p.y), r3(zb)], build: () => prismSolid(O, null, zb, null, zt, ok) }); }
      continue;
    }
    // a chamber: a box (or a manhole's circle), walls 100 mm (150 mm for a manhole)
    let O, I;
    if (ft.circ) {
      const Ro = ft.circ / 2, ri = Ro - 0.15, cuts = [], arcs = [];
      for (const e of ends) { const w = e.pp.s.ri * (e.pp.s.n === 4 ? Math.SQRT1_2 : 1) + 0.05, th = Math.atan2(e.dir[1], e.dir[0]); if (w > 0.92 * ri) continue; const h = Math.asin(w / ri) + 0.06;
        if (arcs.some(([a0, h0]) => Math.abs(((th - a0) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) < h + h0)) continue; arcs.push([th, h]); cuts.push([th, w]); }
      O = circRing(p.x, p.y, Ro, cuts); I = circRing(p.x, p.y, ri, cuts);
    } else {
      const [A0, B0] = t === 'KIP' || t === 'KIL' ? [0.9, ft.rect[0]] : ft.rect, box = (a, b) => [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]];
      if (!(A0 > 0.35 && B0 > 0.35)) { for (const e of ends) setEnd(e, perp(p, e.dir)); continue; }
      O = box(A0, B0).map(W); I = box(A0 - 0.2, B0 - 0.2).map(W);
    }
    let minIL = Infinity; const cand = [];
    for (const e of ends) {
      minIL = Math.min(minIL, e.k ? +e.pp.q.dsIL : +e.pp.q.usIL);
      const ho = rayHits(O, [p.x, p.y], e.dir), hi = rayHits(I, [p.x, p.y], e.dir); if (!ho.length) { setEnd(e, perp(p, e.dir)); continue; }
      const po = edgePlane(O, ho[0].e), cs = po.n[0] * e.dir[0] + po.n[1] * e.dir[1];
      if (cs < 0.25) { const t0 = ho[0].t; setEnd(e, { n: [e.dir[0], e.dir[1], 0], p: [p.x + e.dir[0] * t0, p.y + e.dir[1] * t0, 0] }); continue; }
      setEnd(e, po); if (!hi.length) continue;
      const pi = edgePlane(I, hi[0].e); e.pin = pi; if (dot(po.n, pi.n) < 0.999) continue;
      const s1 = sec(e.pp, e.pp.s.ri, po), s2 = sec(e.pp, e.pp.s.ri, pi); if (s1 && s2) cand.push({ e, f1: ['O', ho[0].e], f2: ['I', hi[0].e], p1: s1.pts, p2: s2.pts });
    }
    if (!fin(p.sl) || !isFinite(minIL)) continue;
    let zf = minIL - 0.03; for (const h of cand) for (const q of h.p2) zf = Math.min(zf, q[2] - 0.03);   // the floor just below the lowest invert
    const zt = +p.sl; let zb = zf - 0.15; if (!(zt > zf + 0.2) || zt - zf > 30) continue;
    for (const h of cand) {   // a hole goes in where it fits inside both faces of the wall and clear of the other holes
      const b1 = faceBox(O, h.f1[1], h.p1), b2 = faceBox(I, h.f2[1], h.p2), m = 0.02;
      if (!(b1.s0 > m && b1.s1 < b1.L - m && b1.z0 > zb + m && b1.z1 < zt - m && b2.s0 > m && b2.s1 < b2.L - m && b2.z0 > zf + m && b2.z1 < zt - m)) continue;
      const clash = holes.some(g => [[g.f1, g.b1, h.f1, b1], [g.f2, g.b2, h.f2, b2]].some(([fa, ba, fb, bb]) => fa[0] === fb[0] && fa[1] === fb[1] && ba.s0 < bb.s1 + m && bb.s0 < ba.s1 + m && ba.z0 < bb.z1 + m && bb.z0 < ba.z1 + m));
      if (!clash) holes.push(Object.assign(h, { b1, b2 }));
    }
    const shift = (pl, d) => ({ n: pl.n, p: [pl.p[0] - pl.n[0] * d, pl.p[1] - pl.n[1] * d, 0] });
    for (const e of ends) {   // a pipe with a hole stops just inside the wall's outside face (the bore carries on through the hole); with no room for a hole (coming in near a corner) it runs on through the wall and 30 mm into the pit
      const h = holes.find(g => g.e === e);
      if (h) setEnd(e, shift(e.pp.ends[e.k], 0.003));
      else if (e.pin && Math.abs(e.pin.n[0] * e.dir[0] + e.pin.n[1] * e.dir[1]) >= 0.25) { setEnd(e, shift(e.pin, 0.03)); zf = Math.min(zf, (e.k ? +e.pp.q.dsIL : +e.pp.q.usIL) - e.pp.s.t - 0.03); }
    }
    zb = zf - 0.15;
    out.solids.push({ kind: 'pit', name: 'PIT_' + (p.name || p.id), org: [r3(p.x), r3(p.y), r3(zb)], build: () => prismSolid(O, I, zb, zf, zt, holes) });
  }
  // ---- a prism (hollow above the floor when I is given), with holes through its walls lined by the pipe's flat sides
  const orient = (loop, n, outer) => { let x = 0, y = 0, z = 0; for (let i = 0; i < loop.length; i++) { const a = loop[i].p, b = loop[(i + 1) % loop.length].p; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); } return ((x * n[0] + y * n[1] + z * n[2]) > 0) === outer ? loop : loop.slice().reverse(); };
  const mkFace = (n, loops) => ({ n, loops: loops.map((l, i) => orient(l, n, i === 0).map(v => v.i)) });
  function prismSolid(O, I, zb, zf, zt, holes) {
    const V = [], vx = p => ({ i: V.push(p) - 1, p }), F = [];
    const Ob = O.map(q => vx([q[0], q[1], zb])), Ot = O.map(q => vx([q[0], q[1], zt])), If = I ? I.map(q => vx([q[0], q[1], zf])) : null, It = I ? I.map(q => vx([q[0], q[1], zt])) : null;
    F.push(mkFace([0, 0, -1], [Ob]), mkFace([0, 0, 1], I ? [Ot, It] : [Ot])); if (I) F.push(mkFace([0, 0, 1], [If]));
    const extra = new Map(), addTo = (f, l) => { const k = f[0] + f[1]; if (!extra.has(k)) extra.set(k, []); extra.get(k).push(l); };
    for (const h of holes) {
      const a = h.p1.map(vx), b = h.p2.map(vx), R = midN(h.e.pp), n = a.length; addTo(h.f1, a); addTo(h.f2, b);
      for (let k = 0; k < n; k++) F.push(mkFace(scl(R[k], -1), [[a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]]]));   // the lining faces the hole's centre
    }
    for (let i = 0; i < O.length; i++) { const j = (i + 1) % O.length, pl = edgePlane(O, i); F.push(mkFace(pl.n, [[Ob[i], Ob[j], Ot[j], Ot[i]], ...(extra.get('O' + i) || [])])); }
    if (I) for (let i = 0; i < I.length; i++) { const j = (i + 1) % I.length, pl = edgePlane(I, i); F.push(mkFace(scl(pl.n, -1), [[If[j], If[i], It[i], It[j]], ...(extra.get('I' + i) || [])])); }
    return { V, F };
  }
  // ---- the pipes: hollow tubes between their end planes
  for (const pp of P) {
    const [p0, p1] = pp.ends.map((pl, k) => pl || perp(k ? pp.b : pp.a, k ? [-pp.dp[0], -pp.dp[1]] : pp.dp));
    const So = sec(pp, pp.s.ro, p0), Si = sec(pp, pp.s.ri, p0), Eo = sec(pp, pp.s.ro, p1), Ei = sec(pp, pp.s.ri, p1); if (!So || !Si || !Eo || !Ei) continue;
    if (So.ts.some((t, k) => !(Eo.ts[k] - t > 0.02)) || Si.ts.some((t, k) => !(Ei.ts[k] - t > 0.02))) continue;   // the pits overlap: no room for the pipe
    const q = pp.q, nm = 'PIPE_' + ((pp.a.name || pp.a.id) + '-' + (pp.b.name || pp.b.id));
    out.solids.push({ kind: 'pipe', name: nm, org: [r3(pp.A[0]), r3(pp.A[1]), r3(+q.usIL)], build: () => {
      const V = [], vx = p => ({ i: V.push(p) - 1, p }), F = [], so = So.pts.map(vx), si = Si.pts.map(vx), eo = Eo.pts.map(vx), ei = Ei.pts.map(vx), R = midN(pp), n = so.length;
      const n0 = dot(p0.n, pp.d) < 0 ? p0.n : scl(p0.n, -1), n1 = dot(p1.n, pp.d) > 0 ? p1.n : scl(p1.n, -1);
      F.push(mkFace(n0, [so, si]), mkFace(n1, [eo, ei]));
      for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; F.push(mkFace(R[k], [[so[k], so[k1], eo[k1], eo[k]]]), mkFace(scl(R[k], -1), [[si[k], si[k1], ei[k1], ei[k]]])); }
      return { V, F };
    } });
  }
  return out;
}
// AutoCAD's ACIS (SAT 7.0) text for one closed polyhedral body: V points, F faces { n: outward normal, loops: [outer (anticlockwise seen from outside), holes...] of vertex indices }
const satNum = v => { if (!isFinite(v)) throw new Error('SAT: a number is not finite'); if (Math.abs(v) < 1e-12) return '0.0'; if (Number.isInteger(v) && Math.abs(v) < 1e15) return v.toFixed(1); return String(v); };
function satDate(d) { const p2 = n => String(n).padStart(2, '0'); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()) + ' ' + d.getFullYear(); }
function satBody(V, F, date) {
  let idx = 3; const N = satNum;
  const faces = F.map(sf => { const f = { sf, face: idx++, surf: idx++, loops: [] }; for (const loop of sf.loops) { if (loop.length < 3) throw new Error('SAT: a loop has fewer than 3 corners'); const L = { loop, lp: idx++, co: [] }; for (let k = 0; k < loop.length; k++) L.co.push(idx++); f.loops.push(L); } return f; });
  const edges = new Map(), coInfo = [];
  for (const f of faces) for (const L of f.loops) { const m = L.loop.length; for (let k = 0; k < m; k++) { const a = L.loop[k], b = L.loop[(k + 1) % m], lo = Math.min(a, b), hi = Math.max(a, b), key = lo + ',' + hi; if (a === b) throw new Error('SAT: a zero-length edge');
    let e = edges.get(key); if (!e) { e = { lo, hi, co: [], fw: [] }; edges.set(key, e); } e.co.push(L.co[k]); e.fw.push(a === lo); coInfo[L.co[k]] = { next: L.co[(k + 1) % m], prev: L.co[(k - 1 + m) % m], e, sense: a === lo ? 'forward' : 'reversed', loop: L.lp }; } }
  for (const e of edges.values()) { if (e.co.length !== 2 || e.fw[0] === e.fw[1]) throw new Error('SAT: the body is not closed'); e.idx = idx++; e.curve = idx++; }
  const verts = new Map(); for (const e of edges.values()) for (const vi of [e.lo, e.hi]) if (!verts.has(vi)) verts.set(vi, { edge: e.idx });
  for (const v of verts.values()) { v.idx = idx++; v.pt = idx++; }
  const rec = new Array(idx);
  rec[0] = 'body $-1 -1 $-1 $1 $-1 $-1 #'; rec[1] = 'lump $-1 -1 $-1 $-1 $2 $0 #'; rec[2] = 'shell $-1 -1 $-1 $-1 $-1 $' + (faces.length ? faces[0].face : -1) + ' $-1 $1 #';
  faces.forEach((f, i) => {
    rec[f.face] = 'face $-1 -1 $-1 $' + (i + 1 < faces.length ? faces[i + 1].face : -1) + ' $' + f.loops[0].lp + ' $2 $-1 $' + f.surf + ' forward single #';
    f.loops.forEach((L, li) => { rec[L.lp] = 'loop $-1 -1 $-1 $' + (li + 1 < f.loops.length ? f.loops[li + 1].lp : -1) + ' $' + L.co[0] + ' $' + f.face + ' #';
      for (const c of L.co) { const ci = coInfo[c], partner = ci.e.co[0] === c ? ci.e.co[1] : ci.e.co[0]; rec[c] = 'coedge $-1 -1 $-1 $' + ci.next + ' $' + ci.prev + ' $' + partner + ' $' + ci.e.idx + ' ' + ci.sense + ' $' + ci.loop + ' $-1 #'; } });
    const ol = f.loops[0].loop, o = V[ol[0]], n0 = f.sf.n, nl = Math.hypot(n0[0], n0[1], n0[2]), n = [n0[0] / nl, n0[1] / nl, n0[2] / nl];
    let u = [V[ol[1]][0] - o[0], V[ol[1]][1] - o[1], V[ol[1]][2] - o[2]]; const k = u[0] * n[0] + u[1] * n[1] + u[2] * n[2]; u = [u[0] - k * n[0], u[1] - k * n[1], u[2] - k * n[2]]; const ul = Math.hypot(u[0], u[1], u[2]); u = [u[0] / ul, u[1] / ul, u[2] / ul];
    rec[f.surf] = 'plane-surface $-1 -1 $-1 ' + [o[0], o[1], o[2], n[0], n[1], n[2], u[0], u[1], u[2]].map(N).join(' ') + ' forward_v I I I I #';
  });
  for (const e of edges.values()) { const a = V[e.lo], b = V[e.hi], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (!(L > 1e-7)) throw new Error('SAT: a zero-length edge');
    rec[e.idx] = 'edge $-1 -1 $-1 $' + verts.get(e.lo).idx + ' 0.0 $' + verts.get(e.hi).idx + ' ' + N(L) + ' $' + e.co[0] + ' $' + e.curve + ' forward @7 unknown #';
    rec[e.curve] = 'straight-curve $-1 -1 $-1 ' + [a[0], a[1], a[2], (b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L].map(N).join(' ') + ' I I #'; }
  for (const [vi, v] of verts) { rec[v.idx] = 'vertex $-1 -1 $-1 $' + v.edge + ' $' + v.pt + ' #'; rec[v.pt] = 'point $-1 -1 $-1 ' + V[vi].map(N).join(' ') + ' #'; }
  const prod = APPN + ' v1.0 ACIS Builder';
  return ['700 0 1 0', '@' + prod.length + ' ' + prod + ' @12 ACIS 32.0 NT @24 ' + satDate(date || new Date()), '1 9.9999999999999995e-007 1e-010', ...rec, 'End-of-ACIS-data'];
}
const satEnc = s => { let o = ''; for (const ch of s) { const c = ch.charCodeAt(0); if (ch === ' ') o += ' '; else if (ch === '_') o += '@'; else if (ch === '@') o += '_'; else if (c >= 0x41 && c <= 0x5e) { o += String.fromCharCode(0x5e - (c - 0x41)); if (ch === 'A') o += ' '; } else o += String.fromCharCode(c ^ 0x5f); } return o; };   // AutoCAD's SAT "encryption" for DXF R2000-R2010
function buildDXF(model, o) {
  o = o || {}; PG.setMode(o.planType, o.frame, o.sideTable); setTS(o); if (o.surfaces) applySurfaces(model, o.surfaces); else applyOvCont(model, o.survey || null);
  model._usvc = (o.shapes || []).filter(s => s && s.usvc);
  const plan = model.plan, D = plan.D, hs = mm => mm * D / 1000, f = v => (+v).toFixed(3), f5 = v => (+v).toFixed(5);
  const win = groundBBox(plan), rect = { x0: win[0], y0: win[1], x1: win[2], y1: win[3] };
  const inset = (r, d) => ({ x0: r.x0 + d, y0: r.y0 + d, x1: r.x1 - d, y1: r.y1 - d });
  const E = [], used = new Map(); let vpMain = '0';
  let hn = 0x100; const HD = () => (hn++).toString(16).toUpperCase();
  const MS = '17', STYLE_H = '29';    // model-space block record and the STANDARD text style in the skeleton
  // layer names, colours and lineweights follow the PBG survey layer standard; every object is BYLAYER (colour, linetype, lineweight)
  const SERV_ACI = 251;
  const rgbInt = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); return m ? parseInt(m[1], 16) : null; };
  const catOfLayer = n => /^E_SERV_COMMS/.test(n) ? 'comms' : /^E_SERV_GAS/.test(n) ? 'gas' : /^E_SERV_ELEC_OH/.test(n) ? 'ohpower' : /^E_SERV_ELEC/.test(n) ? 'power' : /^E_SERV_SWD/.test(n) ? 'storm' : /^E_SERV_SEW/.test(n) ? 'sewer' : /^E_SERV_WAT/.test(n) ? 'water' : null;
  const SVC_ACI = { storm: 3, sewer: 32, water: 5, power: 1, ohpower: 6, comms: 30, gas: 2 };   // fallback index colours; the true colours are the same as on the web plan
  const COLORS = { 'WIPEOUT': 7, 'LEGEND': 7, 'TITLEBLOCK': 7, 'SHEET-BORDER': 7, 'NORTH-ARROW': 7, 'VIEWPORTS': 7, 'GEOREF': 5, 'SUBJECT-SITE-LABEL': 2,
    'E_BLDG': 251, 'E_CONTS': 251, 'E_CONTS_MAJOR': 251, 'E_LOT_BDY': 251, 'E_LOT_BDY SITE': 3, 'E_LOT No.': 251, 'E_ROAD NAMES': 2, 'E_ROAD_KERB': 251,
    'E_SERVICES INFO': 251, 'E_SERV_WAT_HYD_COVERAGE': 30, 'E_EASEMENT': 7, 'E_SERV_NOTES': 7, 'E_DRAIN NOTES': 5, 'E_DRAIN ROOF': 5, 'E_DRAIN PAVE': 30, 'E_DRAIN CATCH': 5, 'E_DRAIN CATCH EXIST': 5, 'E_DRAIN CATCH EXT': 190, 'E_DRAIN GROUND': 3, ...Object.fromEntries(Object.keys(MARK_ACI).map(k => ['E_MARKUP ' + k.toUpperCase(), MARK_ACI[k]])), 'E_SURV INFO': 7, 'E_SURV_FLOW': 5, 'E_SURV_FLOW SLOPE': 5, 'E_EXIST SURFACE TRIANGLES': 6 };
  const LWT = { 'E_DRAIN CATCH': 100, 'E_DRAIN CATCH EXIST': 100, 'E_DRAIN CATCH EXT': 100, 'E_DRAIN NOTES': 35, ...Object.fromEntries(Object.keys(MARK_ACI).map(k => ['E_MARKUP ' + k.toUpperCase(), 35])), 'E_SERV_NOTES': 35, 'E_CONTS': 13, 'E_CONTS_MAJOR': 25, 'E_LOT_BDY SITE': 50 };   // layer lineweights (1/100 mm); everything else is the layer default
  const layerOff = n => /_3D(_NODATA)?$/.test(n) || n === 'E_EXIST SURFACE TRIANGLES' || n === 'PR_DESIGN_SURFACE_3DFACE';   // the 3D layers (and the design surface's faces) are switched off when the file opens
  // linetypes: contours are dashed; each service has a "solid line - letter - solid line" linetype made for this plan scale
  const LTYPES = [];
  const needLT = new Map();
  // linetype patterns: in model metres at the sheet's scale (for PSLTSCALE 0, as this DXF has it); in paper mm when the drawing goes onto a
  // template that has PSLTSCALE 1 (o.paperLT), where AutoCAD scales them by each viewport's scale
  const lk = mm => o.paperLT ? mm : hs(mm);
  const dashLT = () => { if (!needLT.has('DASHED')) { needLT.set('DASHED', 1); LTYPES.push(['0', 'LTYPE', '5', HD(), '330', '2', '100', 'AcDbSymbolTableRecord', '100', 'AcDbLinetypeTableRecord', '2', 'DASHED', '70', '0', '3', 'Dashed __ __ __', '72', '65', '73', '2', '40', f5(lk(9.2)), '49', f5(lk(6.4)), '74', '0', '49', f5(-lk(2.8)), '74', '0']); } return 'DASHED'; };
  // dsh = overhead / pressure: the solid runs are dashed (2.4 mm dash, 1.2 mm gap on paper) with the letter code between
  const textLT = (name, desc, str, dsh, rep) => {   // rep: the length of one repeat on paper (mm), 60 unless given
    if (needLT.has(name)) return name; needLT.set(name, 1);
    const h = lk(2.7), w = 0.8 * h * str.length, gap = w + 2 * lk(1.8), total = lk(rep || 60), els = [];   // AutoCAD allows 12 pattern elements at most
    if (dsh) { const n = 5; for (let i = 0; i < n; i++) { if (i) els.push([-lk(1.2), 0]); els.push([lk(2.4), 0]); } }
    else els.push([Math.max(lk(9), total - gap), 0]);
    els.push([-gap / 2, 1], [-gap / 2, 0]);
    const e = ['0', 'LTYPE', '5', HD(), '330', '2', '100', 'AcDbSymbolTableRecord', '100', 'AcDbLinetypeTableRecord', '2', name, '70', '0', '3', desc, '72', '65', '73', String(els.length), '40', f5(els.reduce((a, v) => a + Math.abs(v[0]), 0))];
    for (const [len, tx] of els) { e.push('49', f5(len)); if (tx) e.push('74', '2', '75', '0', '340', STYLE_H, '46', f5(h), '50', '0.0', '44', f5(-w / 2), '45', f5(-h / 2), '9', str); else e.push('74', '0'); }
    LTYPES.push(e);
    return name;
  };
  // plain dashed linetypes: pattern in paper mm (positive = dash, negative = gap), scaled to model metres unless paper = true
  const dashed = (name, desc, pat, paper) => {
    if (needLT.has(name)) return name; needLT.set(name, 1); const k = paper || o.paperLT ? 1 : D / 1000, tot = pat.reduce((a, v) => a + Math.abs(v), 0) * k;
    const e = ['0', 'LTYPE', '5', HD(), '330', '2', '100', 'AcDbSymbolTableRecord', '100', 'AcDbLinetypeTableRecord', '2', name, '70', '0', '3', desc, '72', '65', '73', String(pat.length), '40', f5(tot)];
    for (const v of pat) e.push('49', f5(v * k), '74', '0'); LTYPES.push(e); return name;
  };
  const LT_LONG = [4.5, -1.2], LT_SHORT = [1.4, -0.9];
  // road edge (kerb): a continuous line with clusters of three short 45-degree whiskers on the verge side (the polylines are oriented so the verge is on the left)
  const LT_OF = {};   // layer -> its linetype name
  const poly = (layer, pts, closed, elev, lt, plinegen, lw) => {
    if (pts.length < 2) return; used.set(layer, 1);
    E.push('0', 'LWPOLYLINE', '5', HD(), '330', MS, '100', 'AcDbEntity', '8', layer);   // colour, linetype and lineweight all come from the layer (BYLAYER)
    E.push('100', 'AcDbPolyline', '90', String(pts.length), '70', String((closed ? 1 : 0) | (plinegen ? 128 : 0)));
    if (elev) E.push('38', f(elev));
    for (const p of pts) { E.push('10', f(p[0]), '20', f(p[1])); if (p[2]) E.push('42', (+p[2]).toFixed(8)); }   // 42: the bulge of an arc from this vertex to the next
  };
  const polyLT = (layer, pts, lt) => {   // a closed polyline with its own linetype (not the layer's)
    used.set(layer, 1); E.push('0', 'LWPOLYLINE', '5', HD(), '330', MS, '100', 'AcDbEntity', '8', layer, '6', lt, '100', 'AcDbPolyline', '90', String(pts.length), '70', '1');
    for (const p of pts) E.push('10', f(p[0]), '20', f(p[1]));
  };
  const mHatch = (layer, loops, alpha, rgb) => {   // rgb: an optional true colour (#rrggbb) instead of the layer colour   // solid fill in model space, transparent (alpha = opacity 0-1); loops: vertex rings (odd-even nesting) or { circle: [x, y, r] }
    if (!loops.length) return; used.set(layer, 1);
    E.push('0', 'HATCH', '5', HD(), '330', MS, '100', 'AcDbEntity', '8', layer, ...(rgb ? ['420', String(parseInt(rgb.slice(1), 16))] : []), '440', String(0x02000000 + Math.round(Math.min(1, Math.max(0, alpha)) * 255)), '100', 'AcDbHatch', '10', '0.0', '20', '0.0', '30', '0.0', '210', '0.0', '220', '0.0', '230', '1.0', '2', 'SOLID', '70', '1', '71', '0', '91', String(loops.length));
    loops.forEach((lp, i) => {
      if (lp.circle) { const [x, y, r] = lp.circle; E.push('92', '3', '72', '1', '73', '1', '93', '2', '10', f(x - r), '20', f(y), '42', '1.0', '10', f(x + r), '20', f(y), '42', '1.0', '97', '0'); }
      else { E.push('92', i ? '2' : '3', '72', '0', '73', '1', '93', String(lp.length)); for (const v of lp) E.push('10', f(v[0]), '20', f(v[1])); E.push('97', '0'); }
    });
    E.push('75', '0', '76', '1', '98', '0');
  };
  const thdG = plan.theta * 180 / Math.PI;
  // Where centred or right-aligned text starts. A TEXT with an alignment (72 / 73) is placed by its alignment point (11), and its first point (10) is
  // the left end of its baseline. AutoCAD works 10 out again when it reads a DXF, so a DXF can carry 11 in both; a DWG is drawn from the points as
  // stored, so 10 must be right or the text slides off its alignment point. The width is the text set in Arial Narrow (the styles' font) at cap height h (AutoCAD's text height for a TrueType font).
  // h72: 0 left, 1 centre, 2 right; v73: 0 baseline, 2 middle; wf: the width factor (41); rotDeg: the text's angle (50).
  // Arial Narrow's character widths (space to ~), in thousandths of the cap height, regular and bold: from Liberation Sans Narrow, whose widths are Arial Narrow's
  const NARROW_W = { r: [331, 331, 423, 663, 663, 1060, 795, 229, 397, 397, 463, 696, 331, 397, 331, 331, 663, 663, 663, 663, 663, 663, 663, 663, 663, 663, 331, 331, 696, 696, 696, 663, 1209, 795, 795, 860, 860, 795, 728, 928, 860, 331, 596, 795, 663, 993, 860, 928, 795, 928, 860, 795, 728, 860, 795, 1125, 795, 795, 728, 331, 331, 331, 559, 663, 397, 663, 663, 596, 663, 663, 331, 663, 663, 265, 265, 596, 265, 993, 663, 663, 663, 663, 397, 596, 331, 663, 596, 860, 596, 596, 596, 398, 309, 398, 696], b: [331, 397, 566, 663, 663, 1060, 860, 283, 397, 397, 463, 696, 331, 397, 331, 331, 663, 663, 663, 663, 663, 663, 663, 663, 663, 663, 397, 397, 696, 696, 696, 728, 1163, 860, 860, 860, 860, 795, 728, 928, 860, 331, 663, 860, 728, 993, 860, 928, 795, 928, 860, 795, 728, 860, 795, 1125, 795, 795, 728, 397, 331, 397, 696, 663, 397, 663, 728, 663, 728, 663, 397, 728, 728, 331, 331, 663, 331, 1060, 728, 728, 728, 728, 463, 663, 397, 728, 663, 928, 663, 663, 596, 463, 334, 463, 696] };
  const narrowW = (s, h, bold) => { const t = bold ? NARROW_W.b : NARROW_W.r; let w = 0; for (const ch of String(s)) { const c = ch.charCodeAt(0); w += (c >= 32 && c < 127 ? t[c - 32] : t[31]) / 1000 * h; } return w; };
  function txtStart(x, y, h, str, rotDeg, h72, v73, wf, bold) {
    const w = narrowW(str, h, bold) * (wf || 1), dx = h72 === 1 ? -w / 2 : h72 === 2 ? -w : 0, dy = v73 === 2 ? -h / 2 : 0, a = (rotDeg || 0) * Math.PI / 180;
    return [x + dx * Math.cos(a) - dy * Math.sin(a), y + dx * Math.sin(a) + dy * Math.cos(a)];
  }
  const text = (layer, x, y, h, str, rot, z, tc) => {   // rot: the angle on the ground; text that would read upside down in the sheet view (the plan is turned by theta) is flipped
    used.set(layer, 1); let r = rot || 0;
    if (layer !== 'GEOREF') { const sa = (((r - thdG) % 360) + 360) % 360; if (sa > 90 && sa < 270) r += 180; }
    const p0 = txtStart(x, y, h, str, r, 1, 2, 1, false);   // (the start of the text, for a DWG: see txtStart)
    E.push('0', 'TEXT', '5', HD(), '330', MS, '100', 'AcDbEntity', '8', layer, ...(tc != null ? ['420', String(tc)] : []), '100', 'AcDbText', '10', f(p0[0]), '20', f(p0[1]), '30', f(z || 0), '40', f(h), '1', dxfAscii(str), '50', f(r), '7', 'TB-TEXT', '72', '1', '11', f(x), '21', f(y), '31', f(z || 0), '100', 'AcDbText', '73', '2');   // (in Arial Narrow, by name: a template's Standard may be another font)
  };
  const poly3 = (layer, pts, closed) => {   // 3D polyline: [x, y, z] vertices
    if (pts.length < 2) return; used.set(layer, 1); const h = HD();
    E.push('0', 'POLYLINE', '5', h, '330', MS, '100', 'AcDbEntity', '8', layer, '100', 'AcDb3dPolyline', '66', '1', '10', '0.0', '20', '0.0', '30', '0.0', '70', closed ? '9' : '8');
    for (const p of pts) E.push('0', 'VERTEX', '5', HD(), '330', h, '100', 'AcDbEntity', '8', layer, '100', 'AcDbVertex', '100', 'AcDb3dPolylineVertex', '10', f(p[0]), '20', f(p[1]), '30', f(p[2]), '70', '32');
    E.push('0', 'SEQEND', '5', HD(), '330', h, '100', 'AcDbEntity', '8', layer);
  };
  const face3 = (layer, a, b, c) => {   // one triangle of the surface mesh
    used.set(layer, 1);
    E.push('0', '3DFACE', '5', HD(), '330', MS, '100', 'AcDbEntity', '8', layer, '100', 'AcDbFace', '10', f(a[0]), '20', f(a[1]), '30', f(a[2]), '11', f(b[0]), '21', f(b[1]), '31', f(b[2]), '12', f(c[0]), '22', f(c[1]), '32', f(c[2]), '13', f(c[0]), '23', f(c[1]), '33', f(c[2]), '70', '0');
  };
  const circle = (layer, x, y, r, tc) => { used.set(layer, 1); E.push('0', 'CIRCLE', '5', HD(), '330', MS, '100', 'AcDbEntity', '8', layer, ...(tc != null ? ['420', String(tc)] : []), '100', 'AcDbCircle', '10', f(x), '20', f(y), '30', '0', '40', f(r)); };
  const ringPoly = (layer, rings) => { for (const r of rings || []) { const p = r.slice(); if (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); poly(layer, p, true); } };

  // boundaries and roads
  if (o.easements !== false && !model.locality) {   // easements: dash-dot outline with a label along the strip
    const ez = easeList(model, (x, y) => x > rect.x0 + hs(6) && x < rect.x1 - hs(6) && y > rect.y0 + hs(6) && y < rect.y1 - hs(6), helvW('EMT', 6 * TS) / 2 * D / 1000);
    if (ez.length) {
      LT_OF['E_EASEMENT'] = dashed('EASEMENT_DASHDOT', 'Easement boundary', [5, -1.2, 0.8, -1.2]);
      for (const e of ez) {
        for (const r of e.rings) { const p = r.slice(); if (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); poly('E_EASEMENT', p, true, 0, null, true); }
        text('E_LOT No.', e.pos[0], e.pos[1], hs(5 * TS), 'EMT', thdG);
      }
    }
  }
  if (o.povl && model.povl && !model.locality) for (const T of POVL_T) {   // planning overlays: one layer per theme (E_OVL_<THEME>), polygon outlines clipped to nothing (whole areas: the DXF user can trim)
    if (!o.povl[T.k] || !model.povl[T.k]) continue; const ly = 'E_OVL_' + T.short.replace(/[^A-Z]+/g, '_').replace(/_+$/, ''); COLORS[ly] = T.aci;
    const offA = new Set(o.povlOff || []); for (const r of model.povl[T.k].results) for (const ft of r.feats) { if (offA.has(T.k + '|' + povlLabel(ft.attributes, r.lay))) continue; for (const rg of ft.geometry.rings || []) { const q = rg.slice(); if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop(); if (q.length > 2) poly(ly, q, true, 0, null, true); } for (const pth of ft.geometry.paths || []) if (pth.length > 1) poly(ly, pth, false, 0, null, true); }
  }
  if ((o.propLots || []).length && !model.locality) {   // proposed lots: their new boundaries (inside the site) and their names and areas
    COLORS['PR_LOT_BDY'] = 1; COLORS['PR_LOT_TEXT'] = 1; LT_OF['PR_LOT_BDY'] = dashed('PLB_DASHDOT', 'Proposed lot boundary', [4, -1.2, 0.8, -1.2]); const site = ((subjOut(model).outer || model.subject.rings) || []).filter(r => r.length >= 3);
    for (const sh of (o.shapes || []).filter(x => x && x.plb && x.pts && x.pts.length >= 2)) for (const part of clipLineToRings(plbLine(sh.pts, 0.6), site)) poly('PR_LOT_BDY', part, false);
    o.propLots.forEach((l, i) => { const t = String(l.name || ('PROPOSED LOT ' + (i + 1))).toUpperCase(); text('PR_LOT_TEXT', l.at[0], l.at[1], hs(4.4 * TS), t, thdG); const cT = Math.cos(model.plan.theta), sT = Math.sin(model.plan.theta), dy = -hs(5.6 * TS); text('PR_LOT_TEXT', l.at[0] - dy * sT, l.at[1] + dy * cT, hs(3.6 * TS), areaLabel(ringArea(l.ring)), thdG); });
  }
  LT_OF['E_LOT_BDY'] = dashed('DASHDOT2', 'Dash dot (.5x)', [2.5, -1.25, 0, -1.25]);   // other lots' boundaries: grey, DASHDOT2
  for (const l of model.lots || []) if (!model.subject.ids.has(l.attributes.lotplan)) for (const r of l.geometry.rings || []) { const p = r.slice(); if (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); poly('E_LOT_BDY', p, true, 0, null, true); }
  if (o.kerbs !== false) { const lt = dashed('KERB-DASHDOT', 'Road kerb dash dot', [3.5, -1, 0.5, -1], false); LT_OF['E_ROAD_KERB'] = lt; for (const l of kerbLines(model)) for (const piece of clipLine(l, rect)) poly('E_ROAD_KERB', piece, false, 0, null, true); }
  ringPoly('E_LOT_BDY SITE', subjOut(model).outer);   // subject site: green, 0.50 mm (layer lineweight)
  for (const sg of subjOut(model).inner) poly('E_LOT_BDY', sg, false, 0, null, true);
  if (PG.mode === 'map') {   // SUBJECT SITE label: yellow box with the text, turned with the plan
    const c = subjectCentroid(model.subject.rings), cc = Math.cos(plan.theta), ss = Math.sin(plan.theta), k = D / 1000, fs = 7 * TS, tw = helvW('SUBJECT SITE', fs, true) + 8 * TS, th = fs + 5 * TS;
    COLORS['SUBJECT-SITE-LABEL'] = 2;
    if (o.numbers !== false) {   // keep the subject house number clear: the label moves up above it when they would overlap
      let sp = null, want0 = ''; for (const v of subjectNumbers(model)) if (v.main) { sp = [v.x, v.y, v.text]; want0 = v.text; }
      if (sp) {
        const dx = sp[0] - c[0], dy = sp[1] - c[1], lx = (cc * dx + ss * dy) / k, ly = (-ss * dx + cc * dy) / k, nh = 7.2 * TS, nw = helvW(String(want0 || sp[2]), nh, true);
        if (Math.abs(lx) < tw / 2 + nw / 2 && Math.abs(ly) < th / 2 + nh / 2) { const off = ly + nh / 2 + th / 2 + 1.5 * TS; c[0] += -ss * off * k; c[1] += cc * off * k; }
      }
    }
    poly('SUBJECT-SITE-LABEL', [[-tw / 2, -th / 2], [tw / 2, -th / 2], [tw / 2, th / 2], [-tw / 2, th / 2]].map(q => [c[0] + (cc * q[0] - ss * q[1]) * k, c[1] + (ss * q[0] + cc * q[1]) * k]), true);
    text('SUBJECT-SITE-LABEL', c[0], c[1], hs(fs * 0.72), 'SUBJECT SITE', plan.theta * 180 / Math.PI);
  }

  // building outlines, with the manual nudge / scale / rotation from the sliders applied
  if (o.buildings !== false && !o.bldHide && !o.bldOff && model.buildings && model.buildings.length) {
    const pan = o.pan || [0, 0], tf = makeTransform(Object.assign({}, plan, { panX: pan[0], panY: pan[1] }));
    const k = 1000 / D, c = Math.cos(plan.theta), s = Math.sin(plan.theta);
    const inv = (X, Y) => { const u = (X - PG.cx - pan[0]) / k, v = (PG.cy + pan[1] - Y) / k; return [plan.cx + c * u - s * v, plan.cy + s * u + c * v]; };
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const b of model.buildings) for (const r of b.rings) for (const q of r) { const t = tf(q[0], q[1]); x0 = Math.min(x0, t[0]); x1 = Math.max(x1, t[0]); y0 = Math.min(y0, t[1]); y1 = Math.max(y1, t[1]); }
    const pv = [(x0 + x1) / 2, (y0 + y1) / 2], off = o.bOffset || [0, 0], sc = o.bScale || 1, rr = (o.bRot || 0) * Math.PI / 180, cr = Math.cos(rr), sr = Math.sin(rr);
    const adj = b => b.rings.map(r => r.map(q => {
      const t = tf(q[0], q[1]); let dx = (t[0] - pv[0]) * sc, dy = (t[1] - pv[1]) * sc;
      return inv(pv[0] + dx * cr - dy * sr + off[0] * k, pv[1] + dx * sr + dy * cr - off[1] * k);
    }));
    for (const b of model.buildings) ringPoly('E_BLDG', adj(b));
  }

  // contours at their elevation; labels on the 5 m lines
  if (o.contours !== false && model.cont && model.cont.feats.length) {
    const idx = contMajor(model.cont.interval), placed = [];
    LT_OF['E_CONTS'] = LT_OF['E_CONTS_MAJOR'] = dashLT();   // contours are dashed (linetype set on the layer)
    const feats = model.cont.feats.slice().sort((a, b) => isMajorLv(b.attributes.elevation_m, idx) - isMajorLv(a.attributes.elevation_m, idx));
    for (const ft of feats) {
      const e = ft.attributes.elevation_m, layer = isMajorLv(e, idx) ? 'E_CONTS_MAJOR' : 'E_CONTS';
      const isMajor = Math.abs(e % 5) < 1e-6;
      for (const p of ft.geometry.paths || []) for (const piece of clipLine(p.map(q => [q[0], q[1]]), rect)) {
        poly(layer, piece, false, e);
        if (o.contLabels === false || (o.contLabelMode === '5' && !isMajor)) continue;
        let L = 0; for (let i = 1; i < piece.length; i++) L += Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]);
        if (L < hs(isMajor ? 44 : 68)) continue;
        const n = Math.max(1, Math.floor(L / hs(220)));
        for (let i = 0; i < n; i++) {
          const pos = pointAlong(piece, L, (i + 0.5) / n);
          if (!pos || placed.some(q => Math.hypot(q[0] - pos[0], q[1] - pos[1]) < hs(isMajor ? 68 : 60) * Math.max(1, TS))) continue;
          placed.push(pos); text('E_CONTS', pos[0], pos[1], hs(4.4 * TS), Math.round(e * 10) / 10, pos[2]);
        }
      }
    }
  }

  // underground services: each pipe is ONE polyline on its own service layer; the layer carries a text linetype (solid line - code - solid line, repeating)
  const SVL = { storm: 'E_SERV_SWD', sewer: 'E_SERV_SEW', water: 'E_SERV_WAT', power: 'E_SERV_ELEC', ohpower: 'E_SERV_ELEC_OH', comms: 'E_SERV_COMMS', gas: 'E_SERV_GAS' };
  const CODE = { storm: 'SWD', sewer: 'SE', water: 'W', power: 'E', ohpower: 'E(OH)', comms: 'C', gas: 'G' }, WHAT = { comms: 'Existing communications', gas: 'Existing gas', storm: 'Existing stormwater drainage', sewer: 'Existing sewer', water: 'Existing water', power: 'Existing electrical', ohpower: 'Existing overhead electrical' };
  // pressure sewer, house connections and rising mains need a different linetype, so (BYLAYER) each gets its own layer
  const svcLayer = (cat, thin, dash, pressure) => pressure ? 'E_SERV_SEW_PRESSURE' : thin ? SVL[cat] + '_CONN' + (dash ? '_D' : '') : dash && cat !== 'ohpower' ? SVL[cat] + (cat === 'storm' ? '_RISING' : '_D') : SVL[cat];
  const svcLbl = [];   // service labels already placed, as { x, y, r } in model metres: the road names keep clear of them
  if (o.services && (model.svc || (model._usvc || []).length)) {
    const rin = inset(rect, 0), placedT = [], placedP = [], placedPC = [], ptJobsD = [], segsD = [], boxesD = [];
    const cc0 = Math.cos(plan.theta), ss0 = Math.sin(plan.theta), kk0 = D / 1000, pq = (x, y) => [(cc0 * x + ss0 * y) / kk0, (-ss0 * x + cc0 * y) / kk0];   // ground -> plan millimetres (y up), for placing labels
    for (const cat of UG_ORDER) {
      const SV = svcView(model, cat); if (!o.services[cat] || !SV) continue;
      for (const r of SV.results) for (const ft of r.feats) {
        const a = ft.attributes || {}, g = ft.geometry, it = r.item;
        if (it.kind === 'point') {
          if (g.x == null || g.x < rin.x0 || g.x > rin.x1 || g.y < rin.y0 || g.y > rin.y1) continue;
          const sz = it.size && it.size(ft.attributes || {});
          const stL = SVL[cat] + '_STRUCT';   // pits and manholes at their real size, on a structures layer for the service
          if (sz && sz.r && sz.unk) { const rg = []; for (let q = 0; q < 32; q++) rg.push([g.x + sz.r * Math.cos(q * Math.PI / 16), g.y + sz.r * Math.sin(q * Math.PI / 16)]); polyLT(stL, rg, dashed('MH-UNKNOWN', 'Manhole size unknown (900 dia assumed)', [1.2, -0.8], false)); }
          else if (sz && sz.r) circle(stL, g.x, g.y, sz.r);
          else if (sz) poly(stL, rotPit(sz.l / 2, sz.w / 2, pitAngle(model, g.x, g.y)).map(q => [g.x + q[0], g.y + q[1]]), true);
          else if (it.sym === 'hyd') { const hr = hs(1.7); poly('E_SERV_WAT_HYD', [[g.x, g.y + hr], [g.x + hr * 0.87, g.y - hr * 0.5], [g.x - hr * 0.87, g.y - hr * 0.5]], true); }   // fire hydrant: triangle
          else circle('E_SERV_POINTS', g.x, g.y, hs((it.symf ? it.symf(a) : it.sym) === 'sub' ? 1.3 : 0.9), rgbInt(UG[cat].color));
          if (it.sym === 'hyd') { placedP.push([g.x, g.y]); ptJobsD.push({ cat, g, ls: ['FH'].concat(o.svcExt && it.xp ? it.xp(a).filter(Boolean) : []), r: 2.2 }); }   // hydrants are always labelled FH
          else if (o.svcExt && (it.xp || it.sym === 'mh') && !placedP.some(p => Math.hypot(p[0] - g.x, p[1] - g.y) < hs(15))) {
            const ls = ptXp(it, a, model, g.x, g.y);
            if (ls.length) { placedP.push([g.x, g.y]); ptJobsD.push({ cat, g, ls, r: Math.max(1, (sz ? (sz.r || Math.max(sz.l, sz.w) / 2) : 1) / kk0) }); }
          }
        } else {
          const isDash = !!(it.dash && it.dash(a)), pressure = cat === 'sewer' && isDash, code = pressure ? 'SE(PUMP)' : CODE[cat], layer = svcLayer(cat, !!it.thin, isDash, pressure);
          if (!LT_OF[layer]) {
            if (it.thin) LT_OF[layer] = isDash ? dashed('SERV_CONN_DASHED', 'Service connection (dashed)', [2.4, -1.2]) : 'Continuous';   // house connections and stubs: plain line, no code
            else LT_OF[layer] = textLT(layer.slice(2), WHAT[cat] + (pressure ? ' (pressure main)' : '') + ' __ ' + code + ' __ ' + code + ' __', code, isDash, cat === 'comms' ? 50 : 60);   // (communications: the C every 50 mm)
          }
          for (const p of g.paths || []) {
            const dia = it.dia ? (+it.dia(a) || 0) : 0;
            if (cat === 'storm' && dia > 0 && !it.thin && p.length > 1) for (const sd of [1, -1]) for (const pc of clipLine(offsetLine(p, sd * dia / 2000), rin)) poly('E_SERV_SWD_OUTLINE', pc, false);
            const fdD = o.svcFlow !== false && (cat === 'sewer' || cat === 'storm') ? svcFlowDir(model, it, a, p) : 0;
            if (fdD) for (const pc of clipLine(p.map(q => [q[0], q[1]]), rin)) for (const t3 of flowArrows(pc, fdD, hs(22 * Math.max(1, TS)), hs(4.8 * TS), hs(1.75 * TS), o.svcLabels !== false && it.lab && !it.thin ? hs(15 * Math.max(1, TS)) : 0)) poly(SVL[cat] + '_FLOW', t3, true);
            for (const piece of clipLine(p.map(q => [q[0], q[1]]), rin)) {
              poly(layer, piece, false, 0, null, true);
              for (let i = 1; i < piece.length; i++) { const A = pq(piece[i - 1][0], piece[i - 1][1]), B = pq(piece[i][0], piece[i][1]); segsD.push([A[0], A[1], B[0], B[1], 0.4]); }
              const cdD = connOn(cat, it, a) ? connDia(a) : 0;
              if (cdD && o.svcLabels !== false && PG.mode !== 'map' && connServes(model, p, cat)) {   // property connection that serves the site: its pipe diameter on the line; none on the infrastructure maps
                let L2 = 0; for (let i = 1; i < piece.length; i++) L2 += Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]);
                const pos2 = L2 >= hs(7) ? pointAlong(piece, L2, 0.5) : null;
                if (pos2 && !placedPC.some(q => Math.hypot(q[0] - pos2[0], q[1] - pos2[1]) < hs(10))) { placedPC.push(pos2); const an2 = pos2[2] * Math.PI / 180; text('E_SERVICES INFO', pos2[0] - Math.sin(an2) * hs(2.4 * TS), pos2[1] + Math.cos(an2) * hs(2.4 * TS), hs(3.0 * TS), cdD + 'mm', pos2[2], 0, rgbInt(UG[cat].color)); }
              }
              if (o.svcLabels !== false && it.lab && !it.thin) {
                const lt0 = it.lab(a), txt = prefixOf(cat, !!pressure) + (lt0 ? ' ' + lt0 : ''); let L = 0; for (let i = 1; i < piece.length; i++) L += Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]);
                if (!txt || (cat === 'comms' && !lt0) || L < Math.max(hs(32), hs(txt.length * 2.9 * TS + 11))) continue;
                const pos = pointAlong(piece, L, 0.5);
                if (pos && !placedT.some(q => Math.hypot(q[0] - pos[0], q[1] - pos[1]) < hs(28))) {
                  placedT.push(pos); const an = pos[2] * Math.PI / 180;
                  text('E_SERVICES INFO', pos[0] - Math.sin(an) * hs(5.6 * TS), pos[1] + Math.cos(an) * hs(5.6 * TS), hs(3.7 * TS), txt, pos[2], 0, rgbInt(UG[cat].color));   // service type, size and material, just beside the line
                  const t2 = o.svcExt && it.x2 ? it.x2(a) : ''; if (t2) text('E_SERVICES INFO', pos[0] - Math.sin(an) * hs(9.9 * TS), pos[1] + Math.cos(an) * hs(9.9 * TS), hs(3.1 * TS), t2, pos[2], 0, rgbInt(UG[cat].color));   // invert levels, one line further out
                  const bw = Math.max(helvW(txt, 3.7 * TS), t2 ? helvW(t2, 3.1 * TS) : 0), pp = pq(pos[0], pos[1]); svcLbl.push({ x: pos[0], y: pos[1], r: hs(bw / 2 + 2) }); boxesD.push({ x: pp[0], y: pp[1], a: an - plan.theta, x0: -bw / 2, x1: bw / 2, y0: 3.5 * TS, y1: (t2 ? 11.6 : 7.6) * TS });
                }
              }
            }
          }
        }
      }
    }

    // point labels (manholes, pits, fittings): level where they fit, turned or moved to the other side where they would run over a pipe or another label
    if (ptJobsD.length) {
      const res = placePtLabels(ptJobsD.map(j => ({ p: pq(j.g.x, j.g.y), r: j.r, w: j.ls.map(l => helvW(l, 3.7 * TS)) })), segsD, boxesD, TS, null);
      ptJobsD.forEach((j, k) => { const r = res[k], ra = r.rot * Math.PI / 180, ca = Math.cos(ra), sa = Math.sin(ra);
        j.ls.forEach((l, i) => { const cx = r.xs + helvW(l, 3.4 * TS) / 2, cy = (2.5 - i * 4.1) * TS, ux = cx * ca - cy * sa, uy = cx * sa + cy * ca;
          text('E_SERVICES INFO', j.g.x + (cc0 * ux - ss0 * uy) * kk0, j.g.y + (ss0 * ux + cc0 * uy) * kk0, hs(3.4 * TS), l, plan.theta * 180 / Math.PI + r.rot, 0, rgbInt(UG[j.cat].color)); }); svcLbl.push({ x: j.g.x, y: j.g.y, r: hs(Math.max(...j.ls.map(l => helvW(l, 3.4 * TS))) + 4) }); });
    }

    // hydrant coverage check (orange): the hose lays from the hydrants that between them reach every part of the site, each to the furthest point it serves
    if (o.hydAn && o.services.water && model.hose) {
      const ha = hydAnalysis(model);
      if (ha && ha.lays) {
        const HL = 'E_SERV_WAT_HYD_COVERAGE'; LT_OF[HL] = dashed('HYD_ANALYSIS_DASHED', 'Hydrant coverage check', [3, -1.6]);
        for (const lay of hoseLays(model, o)) {
          poly(HL, lay.path, false);
          const hr = hs(3.2), ring = []; for (let q = 0; q < 24; q++) ring.push([lay.h[0] + hr * Math.cos(q * Math.PI / 12), lay.h[1] + hr * Math.sin(q * Math.PI / 12)]); poly(HL, ring, true);   // a ring round the hydrant used
          let L = 0; for (let i = 1; i < lay.path.length; i++) L += Math.hypot(lay.path[i][0] - lay.path[i - 1][0], lay.path[i][1] - lay.path[i - 1][1]);
          let acc = 0, mx = lay.h[0], my = lay.h[1], an = 0;
          for (let i = 1; i < lay.path.length; i++) { const sl = Math.hypot(lay.path[i][0] - lay.path[i - 1][0], lay.path[i][1] - lay.path[i - 1][1]); if (acc + sl >= L / 2 || i === lay.path.length - 1) { const t = sl ? (L / 2 - acc) / sl : 0; mx = lay.path[i - 1][0] + (lay.path[i][0] - lay.path[i - 1][0]) * t; my = lay.path[i - 1][1] + (lay.path[i][1] - lay.path[i - 1][1]) * t; an = Math.atan2(lay.path[i][1] - lay.path[i - 1][1], lay.path[i][0] - lay.path[i - 1][0]); break; } acc += sl; }
          if (an > Math.PI / 2) an -= Math.PI; else if (an <= -Math.PI / 2) an += Math.PI;
          text(HL, mx - Math.sin(an) * hs(2.2 * TS), my + Math.cos(an) * hs(2.2 * TS), hs(5.4 * TS), lay.d.toFixed(1) + ' m' + (lay.over ? ' (OVER ' + ha.hose + ' m)' : ''), an * 180 / Math.PI);
        }
      }
    }

    // 3D pipe inverts (layers E_SERV_SWD_3D, E_SERV_SEW_3D; off when the file opens): one 3D polyline per pipe at the invert level from the GIS data,
    // levels interpolated along the pipe. Pipes with no recorded level are not modelled in 3D: they get a red line at the average ground level, labelled "(no 3D data)".
    const ilOf = (it, a) => { const t = it.x2 ? it.x2(a) : '', u = /USIL\s+(-?\d+(?:\.\d+)?)/.exec(t), d = /DSIL\s+(-?\d+(?:\.\d+)?)/.exec(t); return [u ? +u[1] : null, d ? +d[1] : null]; };
    const placedN = [];
    for (const cat of ['storm', 'sewer']) {
      const SV = svcView(model, cat); if (!o.services[cat] || !SV) continue;
      const L3 = SVL[cat] + '_3D', LN = L3 + '_NODATA';
      for (const r of SV.results) for (const ft of r.feats) {
        const it = r.item, a = ft.attributes || {}, g = ft.geometry; if (it.kind !== 'line' || it.thin || !g || !g.paths) continue;
        const [us, ds] = ilOf(it, a);
        for (const p0 of g.paths) {
          const p = p0.map(q => [q[0], q[1]]); if (p.length < 2 || !clipLine(p, rin).length) continue;
          const ch = [0]; for (let i = 1; i < p.length; i++) ch.push(ch[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
          const Lt = ch[ch.length - 1]; if (!(Lt > 0.05)) continue;
          if (us != null || ds != null) {
            let zs, ze;   // invert level at the first and last vertex
            if (us != null && ds != null) {
              zs = us; ze = ds;   // which end is upstream is not in the data: the end with the more even cover below the ground surface is taken as the upstream one
              const gs = levelAt(model, p[0][0], p[0][1]), ge = levelAt(model, p[p.length - 1][0], p[p.length - 1][1]);
              if (gs != null && ge != null && Math.abs((gs - ds) - (ge - us)) + 0.05 < Math.abs((gs - us) - (ge - ds))) { zs = ds; ze = us; }
            } else zs = ze = us != null ? us : ds;   // only one end recorded: held level
            poly3(L3, p.map((q, i) => [q[0], q[1], zs + (ze - zs) * ch[i] / Lt]));
          } else {
            const n = Math.max(2, Math.min(30, Math.ceil(Lt / 2))); let sum = 0, cnt = 0;
            for (let k = 0; k <= n; k++) { const pos = pointAlong(p, Lt, k / n), z = pos && levelAt(model, pos[0], pos[1]); if (z != null) { sum += z; cnt++; } }
            if (!cnt) continue;
            const zavg = sum / cnt; poly(LN, p, false, zavg);
            if (Lt >= hs(40)) { const pos = pointAlong(p, Lt, 0.5), an = pos ? pos[2] * Math.PI / 180 : 0;
              if (pos && !placedN.some(q => Math.hypot(q[0] - pos[0], q[1] - pos[1]) < hs(30))) { placedN.push(pos); text(LN, pos[0] - Math.sin(an) * hs(3.6 * TS), pos[1] + Math.cos(an) * hs(3.6 * TS), hs(3.4 * TS), CODE[cat] + ' (no 3D data)', pos[2], zavg); } }
          }
        }
      }
    }
  }

  // existing ground surface from the open-data contours (not surveyed): a crude triangle mesh over about twice the size of the site, as 3D faces (layer off when the file opens)
  if (hasContours(model)) for (const t of surfaceTriangles(model)) face3('E_EXIST SURFACE TRIANGLES', t[0], t[1], t[2]);

  // direction of fall arrows and surface levels, estimated from the contours (optional)
  if ((o.flow || o.levels) && hasContours(model)) {
    const c = Math.cos(plan.theta), sn = Math.sin(plan.theta), placedFlow = [];
    if (o.flow) {
      const ri = inset(rect, hs(7)), L = hs(FLOW_LEN), hl = hs(2.4), ca = Math.cos(0.45), sa = Math.sin(0.45);
      const tfv = makeTransform(Object.assign({}, plan, { panX: (o.pan && o.pan[0]) || 0, panY: (o.pan && o.pan[1]) || 0 })), MP = PG.map;   // only arrows inside the sheet window (the viewport) are needed
      for (const [x, y] of flowLattice(plan, win)) {
        if (x < ri.x0 || x > ri.x1 || y < ri.y0 || y > ri.y1) continue;
        { const q = tfv(x, y); if (q[0] < MP.x + 7 || q[0] > MP.x + MP.w - 7 || q[1] < MP.y + 7 || q[1] > MP.y + MP.h - 7) continue; }
        const fd = fallAt(model, x, y); if (!fd) continue;
        const tx = x - fd[0] * L / 2, ty = y - fd[1] * L / 2, hx = x + fd[0] * L / 2, hy = y + fd[1] * L / 2;
        poly('E_SURV_FLOW', [[tx, ty], [hx, hy]], false);
        poly('E_SURV_FLOW', [[hx - hl * (fd[0] * ca - fd[1] * sa), hy - hl * (fd[1] * ca + fd[0] * sa)], [hx, hy], [hx - hl * (fd[0] * ca + fd[1] * sa), hy - hl * (fd[1] * ca - fd[0] * sa)]], false, 0, null, false, 25);
        { const q = tfv(x, y); if (q[0] > MP.x + 9 && q[0] < MP.x + MP.w - 9 && q[1] > MP.y + 9 && q[1] < MP.y + MP.h - 9) placedFlow.push({ x, y, fd, q }); }   // the arrows that get a grade
      }
    }
    if (o.flow && PG.flowGrades) for (const c of placedFlow) {   // the grade on every arrow, in %, as on the web plan
      let r = Math.atan2(c.fd[1], c.fd[0]) * 180 / Math.PI; const sa2 = (((r - thdG) % 360) + 360) % 360; if (sa2 > 90 && sa2 < 270) r += 180;   // along the arrow, reading upright
      const rr = r * Math.PI / 180; text('E_SURV_FLOW SLOPE', c.x - Math.sin(rr) * hs(1.4), c.y + Math.cos(rr) * hs(1.4), hs(2.2), gradePct(c.fd[2]), r);
    }
    if (o.levels) {
      const ri = inset(rect, hs(4)), k = D / 1000;
      for (const p of levelPoints(model, 3.5 * k)) {
        if (p.x < ri.x0 || p.x > ri.x1 || p.y < ri.y0 || p.y > ri.y1) continue;
        const z = levelAt(model, p.px, p.py); if (z == null) continue;
        const gx = p.x - p.cx, gy = p.y - p.cy, u = c * gx + sn * gy, v = -sn * gx + c * gy, ul = Math.hypot(u, v) || 1, uu = u / ul, vv = v / ul;
        const lab = 'RL ' + z.toFixed(1), w = helvW(lab, 4.8 * TS, true), uo = uu > 0.3 ? 2.8 * TS + w / 2 : uu < -0.3 ? -(2.8 * TS + w / 2) : 0, vo = vv > 0.3 ? 5.1 * TS : vv < -0.3 ? -4.7 * TS : 0;
        poly('E_SURV INFO', [[p.px - hs(1.6), p.py], [p.px + hs(1.6), p.py]], false, 0, null, false, 25); poly('E_SURV INFO', [[p.px, p.py - hs(1.6)], [p.px, p.py + hs(1.6)]], false, 0, null, false, 25);
        text('E_SURV INFO', p.x + (c * uo - sn * vo) * k, p.y + (sn * uo + c * vo) * k, hs(3.44 * TS), lab, plan.theta * 180 / Math.PI);
      }
    }
  }

  // road names
  if (o.streets !== false && model.streets) {
    const byName = new Map(), ins = inset(rect, hs(4));
    for (const ft of model.streets) {
      const name = streetLabel(ft.attributes); if (!name || !ft.geometry) continue;
      for (const p of ft.geometry.paths || []) for (const piece of clipLine(p.map(q => [q[0], q[1]]), ins)) {
        let L = 0; for (let i = 1; i < piece.length; i++) L += Math.hypot(piece[i][0] - piece[i - 1][0], piece[i][1] - piece[i - 1][1]);
        if (!byName.has(name) || byName.get(name).L < L) byName.set(name, { piece, L });
      }
    }
    const roadRings = (model.roads || []).flatMap(f => (f.geometry && f.geometry.rings) || []);
    const nameLbl = [];
    for (const [name, v] of byName) {
      if (v.L < hs(Math.max(12, name.length * 3.6 * TS))) continue;
      const tw = name.length * hs(5 * TS) * 0.62, rN = tw / 2 + hs(2); let pos = null, fb = null;
      for (const fr of [0.5, 0.36, 0.64, 0.24, 0.76, 0.14, 0.86]) {   // the middle of the road, or the nearest spot along it that is clear of the service labels and other names
        const p = streetSpot(v.piece, v.L, tw, roadRings, 60, fr); if (!p) continue;
        const clr = Math.min(...svcLbl.concat(nameLbl).map(q => Math.hypot(q.x - p[0], q.y - p[1]) - q.r - rN), 1e9);
        if (clr >= 0) { pos = p; break; } if (!fb || clr > fb.clr) fb = { p, clr };
      }
      if (!pos && fb) pos = fb.p;
      if (pos) { nameLbl.push({ x: pos[0], y: pos[1], r: tw / 2 }); text('E_ROAD NAMES', pos[0], pos[1], hs(5 * TS), name, pos[2]); }
    }
  }

  // house numbers: one per lot, the searched number on the subject lot; the lot on plan under each (layer E_LOT_ON_PLAN) when it is switched on
  { const cT = Math.cos(plan.theta), sT = Math.sin(plan.theta);
    for (const v of lotLabels(model, o)) { if (v.num) text('E_LOT No.', v.x, v.y, hs((v.subj ? 6 : 5) * TS), v.num, thdG);
      if (v.lpt) { const dy = v.num ? -hs(2 * TS + LOTPLAN_GAP() + 0.78 * LOTPLAN_FS()) - hs(1.2 * TS) : 0; text('E_LOT_ON_PLAN', v.x - dy * sT, v.y + dy * cT, hs(LOTPLAN_FS()), v.lpt, thdG); } } }

  // georeferencing: every coordinate in this file is a real-world GDA2020 MGA easting / northing in metres (nothing is shifted to a local origin)
  const wk = model.subject.wkid, crs = 'GDA2020 / MGA zone ' + (wk - 7800) + ' (EPSG:' + wk + ')';
  { const k = hs(4), fx = v => (+v).toFixed(3);
    for (const [cx, cy, tag, dy] of [[rect.x0, rect.y0, 'SW', 1], [rect.x1, rect.y1, 'NE', -1]]) {
      poly('GEOREF', [[cx - k, cy], [cx + k, cy]], false); poly('GEOREF', [[cx, cy - k], [cx, cy + k]], false);
      const lc = o.localDatum && o.localDatum.T ? ovToLocal(o.localDatum.T, cx, cy) : null;
      text('GEOREF', cx + (tag === 'SW' ? 1 : -1) * hs(34), cy + dy * hs(3.5), hs(2.2), tag + ' corner  E ' + fx(lc ? lc[0] : cx) + '  N ' + fx(lc ? lc[1] : cy), 0);
    }
    text('GEOREF', (rect.x0 + rect.x1) / 2, rect.y0 + hs(3.5), hs(2.2), o.localDatum && o.localDatum.T ? 'Local coordinates of ' + String(o.localDatum.name || 'the overlay').toUpperCase() + ' (placed on ' + crs + ' by fitting it to the site)' : crs + ' - real-world eastings / northings in metres', 0);
  }

  // ---- a local datum (an overlay's own coordinates, e.g. a survey plan's): the model is written in that drawing's coordinates instead of MGA
  const LD = o.localDatum && o.localDatum.T && o.localDatum.T.s > 0 ? o.localDatum : null, LT = LD ? LD.T : null, toL = (x, y) => ovToLocal(LT, x, y), LDr = LD ? LT.r * 180 / Math.PI : 0, LDk = LD ? 1 / LT.s : 1;
  // ---- paper space: the title block, sheet border and north arrow, and one viewport looking at the model with the same extents as the web display
  const PS = '1B', SHEET_H = PG.H, P2 = [], P3 = [], BF = [], BLK = [], BREC = []; let PT = P2;   // P3 (north arrow, legend and their wipeouts) is written after the viewports so it draws on top of them
  const pf = v => (+v).toFixed(4);
  // WIPEOUT: a white-masked polygon, so what is behind it (the viewport's model view) is hidden; vertices in paper mm
  const pWipe = pts => {
    used.set('WIPEOUT', 1);
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), bx = Math.min(...xs), by = Math.min(...ys), bw = Math.max(...xs) - bx || 1, bh = Math.max(...ys) - by || 1;
    PT.push('0', 'WIPEOUT', '5', HD(), '330', PS, '100', 'AcDbEntity', '67', '1', '8', 'WIPEOUT', '100', 'AcDbWipeout', '90', '0', '10', pf(bx), '20', pf(by), '30', '0', '11', pf(bw), '21', '0', '31', '0', '12', '0', '22', pf(bh), '32', '0', '13', '1.0', '23', '1.0',
      '340', '0', '70', '7', '280', '1', '281', '50', '282', '50', '283', '0', '360', '0', '71', '2', '91', String(pts.length + 1));
    for (const p of pts.concat([pts[0]])) PT.push('14', pf((p[0] - bx) / bw - 0.5), '24', pf(0.5 - (p[1] - by) / bh));
  };
  const pPoly = (layer, vs, closed, aci, lt, lw, cw, tc) => {
    used.set(layer, 1);
    PT.push('0', 'LWPOLYLINE', '5', HD(), '330', PS, '100', 'AcDbEntity', '67', '1', '8', layer, ...(lt ? ['6', lt] : []), ...(aci ? ['62', String(aci)] : []), ...(tc != null ? ['420', String(tc)] : []), ...(lw ? ['370', String(snapLw(lw))] : []), '100', 'AcDbPolyline', '90', String(vs.length), '70', closed ? '1' : '0', ...(cw ? ['43', String(cw)] : []));
    for (const v of vs) { PT.push('10', pf(v[0]), '20', pf(v[1])); if (v[2]) PT.push('42', pf(v[2])); }
  };
  const pLine = (layer, x1, y1, x2, y2, lw, aci) => {
    used.set(layer, 1);
    PT.push('0', 'LINE', '5', HD(), '330', PS, '100', 'AcDbEntity', '67', '1', '8', layer, ...(aci ? ['62', String(aci)] : []), '370', String(snapLw(lw)), '100', 'AcDbLine', '10', pf(x1), '20', pf(y1), '30', '0', '11', pf(x2), '21', pf(y2), '31', '0');
  };
  const pHatch = (layer, loops, aci, alpha, tc) => {   // solid fill, odd-even nesting (so letters knock out of the block and counters fill back in); alpha: opacity 0-1, tc: true colour
    used.set(layer, 1);
    PT.push('0', 'HATCH', '5', HD(), '330', PS, '100', 'AcDbEntity', '67', '1', '8', layer, '62', String(aci), ...(tc != null ? ['420', String(tc)] : []), ...(alpha != null ? ['440', String(0x02000000 + Math.round(Math.min(1, Math.max(0, alpha)) * 255))] : []), '100', 'AcDbHatch', '10', '0.0', '20', '0.0', '30', '0.0', '210', '0.0', '220', '0.0', '230', '1.0', '2', 'SOLID', '70', '1', '71', '0', '91', String(loops.length));
    loops.forEach((lp, i) => { PT.push('92', i ? '2' : '3', '72', '0', '73', '1', '93', String(lp.length)); for (const v of lp) PT.push('10', pf(v[0]), '20', pf(v[1])); PT.push('97', '0'); });
    PT.push('75', '0', '76', '1', '98', '0');
  };
  const pDisc = (layer, x, y, r, rgb) => {   // filled circle in a true colour (hatch with a two-vertex bulge polyline)
    used.set(layer, 1);
    PT.push('0', 'HATCH', '5', HD(), '330', PS, '100', 'AcDbEntity', '67', '1', '8', layer, '62', '7', '420', String((rgb[0] << 16) | (rgb[1] << 8) | rgb[2]), '100', 'AcDbHatch', '10', '0.0', '20', '0.0', '30', '0.0', '210', '0.0', '220', '0.0', '230', '1.0', '2', 'SOLID', '70', '1', '71', '0', '91', '1',
      '92', '3', '72', '1', '73', '1', '93', '2', '10', pf(x - r), '20', pf(y), '42', '1.0', '10', pf(x + r), '20', pf(y), '42', '1.0', '97', '0', '75', '0', '76', '1', '98', '0');
  };
  const pSolid = (layer, pts, aci) => {
    used.set(layer, 1); const q = pts.length === 3 ? [pts[0], pts[1], pts[2], pts[2]] : pts;
    PT.push('0', 'SOLID', '5', HD(), '330', PS, '100', 'AcDbEntity', '67', '1', '8', layer, '62', String(aci), '100', 'AcDbTrace');
    q.forEach((p, i) => PT.push(String(10 + i), pf(p[0]), String(20 + i), pf(p[1]), String(30 + i), '0'));
  };
  const pText = (layer, style, x, y, h, str, anchor, rot, aci, obl, tc) => {
    used.set(layer, 1); const al = anchor === 'middle' ? '1' : anchor === 'end' ? '2' : '0', p0 = al === '0' ? [x, y] : txtStart(x, y, h, str, rot || 0, +al, 0, 0.9665, style === 'TB-TEXT-BOLD');
    PT.push('0', 'TEXT', '5', HD(), '330', PS, '100', 'AcDbEntity', '67', '1', '8', layer, ...(aci ? ['62', String(aci)] : []), ...(tc != null ? ['420', String(tc)] : []), '100', 'AcDbText', '10', pf(p0[0]), '20', pf(p0[1]), '30', '0', '40', pf(h), '1', dxfAscii(str), '50', pf(rot || 0), '41', '0.9665', ...(obl ? ['51', String(obl)] : []), '7', style);
    if (al !== '0') PT.push('72', al, '11', pf(x), '21', pf(y), '31', '0');
    PT.push('100', 'AcDbText', '73', '0');
  };
  const unesc = t => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const attrsOf = tag => { const a = {}; tag.replace(/([\w:-]+)="([^"]*)"/g, (m, k, v) => { a[k] = v; return m; }); return a; };
  if (o.details && o.details.length && !model.locality) {   // detail plan references: the rectangle and a note pointing to its sheet
    const LD = 'P_DETAIL REF'; COLORS[LD] = 6;
    o.details.forEach((d, k) => {
      const st = detRefSty(d, k), P = detailCorners(d), c = Math.cos(d.theta), sn = Math.sin(d.theta), hh = hs(3.5 * TS * st.k), up = hs(1.6 * TS), aci = d.ref && d.ref.col ? (MARK_ACI[d.ref.col] || null) : null, taci = d.ref && d.ref.tcol ? (MARK_ACI[d.ref.tcol] || null) : aci;
      if (!aci && !(d.ref && (d.ref.w || d.ref.lt))) poly(LD, P, true);
      else { used.set(LD, 1); E.push('0', 'LWPOLYLINE', '5', HD(), '330', MS, '100', 'AcDbEntity', '8', LD, ...(st.dash ? [] : ['6', 'CONTINUOUS']), ...(aci ? ['62', String(aci)] : []), '370', String(Math.min(211, Math.max(5, Math.round(st.w * 20) * 5))), '100', 'AcDbPolyline', '90', String(P.length), '70', '1'); for (const p of P) E.push('10', f(p[0]), '20', f(p[1])); }
      st.lines.forEach((ln, j) => { const tw = helvW(ln, hh, true), dn = (st.lines.length - 1 - j) * hh * 1.2; text(LD, P[0][0] + st.toff[0] + c * tw / 2 - sn * (up + dn), P[0][1] + st.toff[1] + sn * tw / 2 + c * (up + dn), hh, ln, d.theta * 180 / Math.PI, 0, taci ? rgbInt(aciTrue(taci)) : null); });
    });
  }
  if (!model.locality) {   // earthworks: each pad's outline as built (rounded corners followed) – a polyline at its level when the pad is flat, a 3D polyline when its corners differ;
    // the toe of the batters (where they meet the ground) as 3D polylines; and the design surface as 3D faces, on a layer that is off when the file opens
    const pads = (o.shapes || []).filter(x => x && x.pad && x.pts && x.pts.length >= 3).map(padGeom), LP = 'PR_EARTHWORKS_PAD', LT2 = 'PR_EARTHWORKS_BATTER_TOE', LF = 'PR_DESIGN_SURFACE_3DFACE';
    COLORS[LP] = 30; LWT[LP] = 35; COLORS[LT2] = 34; LWT[LT2] = 18; COLORS[LF] = 8; LWT[LF] = 0;
    for (const p of pads) { const Z = padZ(p), lo = Math.min(...Z), hi = Math.max(...Z); if (hi - lo < 0.0005) poly(LP, p.pts, true, +((lo + hi) / 2).toFixed(4) || 0.0001); else poly3(LP, p.pts.map((q, i) => [q[0], q[1], Z[i]]), true); }
    { const LPV = 'PR_PAVEMENT'; COLORS[LPV] = 8; LWT[LPV] = 35; for (const v of (o.shapes || []).filter(x => x && x.dpave && x.pts && x.pts.length >= 3)) poly(LPV, v.pts, true); }
    { const LFL = 'PR_EARTHWORKS_FEATURE_LINE'; COLORS[LFL] = 30; LWT[LFL] = 35; for (const f of (o.shapes || []).filter(x => x && x.fl && x.pts && x.pts.length >= 2)) { const Z = flZ(f); poly3(LFL, f.pts.map((q, i) => [q[0], q[1], Z[i]]), flClosed(f)); } }
    if (o.padGrid && pads.length) { const g = o.padGrid, B = Object.assign({}, g, { Z: new Float32Array(g.Z.length) }); for (let i = 0; i < g.Z.length; i++) B.Z[i] = g.Z[i] === g.Z[i] ? 1 : 0; gridStats(B);
      const zAt = (x, y) => { const v = o.zeAt ? o.zeAt(x, y) : null; if (v != null && isFinite(v)) return v; const w = gridAt(g, x, y); return w === w ? w : 0; };
      for (const ft of gridContours(B, 0.5, null).feats) { if (Math.abs(+ft.attributes.elevation_m - 0.5) > 0.01) continue; for (const pth of ft.geometry.paths) { if (pth.length < 3) continue; const cl = Math.hypot(pth[0][0] - pth[pth.length - 1][0], pth[0][1] - pth[pth.length - 1][1]) < 1e-6, P = cl ? pth.slice(0, -1) : pth;
        poly3(LT2, P.map(q => [q[0], q[1], +zAt(q[0], q[1]).toFixed(3)]), cl); } } }
    if (o.design && o.design.grid) { const g = o.design.grid, cells = (g.W - 1) * (g.H - 1), st = Math.max(1, Math.ceil(Math.sqrt(cells / 20000))), P = (i, j) => { const v = g.Z[j * g.W + i]; return v === v ? [g.x0 + i * g.cx, g.y0 + j * g.cy, +v.toFixed(3)] : null; };   // about 40,000 faces at most
      for (let j = 0; j + st < g.H; j += st) for (let i = 0; i + st < g.W; i += st) { const a = P(i, j), b = P(i + st, j), c = P(i + st, j + st), d = P(i, j + st); if (a && b && c) face3(LF, a, b, c); else if (a && b && d) face3(LF, a, b, d); if (a && c && d) face3(LF, a, c, d); else if (b && c && d && !(a && b && c)) face3(LF, b, c, d); } }
  }
  if (o.design && o.design.grid && !model.locality) {   // the design surface's contours
    const LD = 'PR_DESIGN_CONTOUR'; COLORS[LD] = 32; LWT[LD] = 18; const gb = groundBBox(model.plan), gc = gridContours(o.design.grid, o.design.iv || 0.25, [gb[0] - 20, gb[1] - 20, gb[2] + 20, gb[3] + 20]);
    for (const f of gc.feats) for (const p of f.geometry.paths) if (p.length >= 2) poly(LD, p, false, +f.attributes.elevation_m);
  }
  if (o.cutfill && o.cutfill.D && !model.locality) {   // cut (red) and fill (blue) as see-through hatches
    const cf = o.cutfill, LC = 'PR_CUT', LF = 'PR_FILL'; COLORS[LC] = 1; COLORS[LF] = 5; const cut = [], fil = [], t = cf.tol || 0;
    for (let j = 0; j < cf.H; j++) { let i = 0; while (i < cf.W) { const v = cf.D[j * cf.W + i], k = v > t ? 1 : v < -t ? -1 : 0; if (!k) { i++; continue; } let e = i + 1; while (e < cf.W) { const w2 = cf.D[j * cf.W + e]; if ((w2 > t ? 1 : w2 < -t ? -1 : 0) !== k) break; e++; }
      const xa = cf.x0 + i * cf.c, xb = cf.x0 + e * cf.c, ya = cf.y0 + j * cf.c, yb = ya + cf.c; (k > 0 ? fil : cut).push([[xa, ya], [xb, ya], [xb, yb], [xa, yb]]); i = e; } }
    if (cut.length) mHatch(LC, cut, 0.25); if (fil.length) mHatch(LF, fil, 0.25);
  }
  if (o.drn && (o.drn.pits || []).length && !model.locality) {   // the proposed stormwater network: pits to scale, pipes, names and levels
    const LP = 'PR_SW_PIT', LL = 'PR_SW_PIPE', LT = 'PR_SW_TEXT'; COLORS[LP] = COLORS[LL] = COLORS[LT] = 5; LWT[LP] = 35; LWT[LL] = 50;
    const byId = new Map(o.drn.pits.map(p => [p.id, p]));
    for (const q of o.drn.pipes || []) { const a = byId.get(q.us), b = byId.get(q.ds); if (!a || !b) continue; poly(LL, [[a.x, a.y], [b.x, b.y]], false);
      const L = Math.hypot(b.x - a.x, b.y - a.y), DL = o.drnLay || {};
      if (DL.ends) { const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, r = Math.atan2(uy, ux) * 180 / Math.PI, fe = hs(2.6 * TS * 0.85), sd = hs(1.6) + fe * 0.35;   // the inverts at each end, along the pipe near the pit (centred text, turned to read the right way)
        for (const [P, il, e2] of [[a, q.usIL, 1], [b, q.dsIL, -1]]) { if (il == null || !isFinite(il)) continue; const t = 'IL ' + il.toFixed(2), d = pitSymbol(P, q.dia).ext + hs(1.2), tw = t.length * fe * 0.62; if (L < 2 * (d + tw) + hs(1)) continue;
          text(LT, P.x + ux * (d + tw / 2) * e2 + uy * sd, P.y + uy * (d + tw / 2) * e2 - ux * sd, fe, t, r); } }
      if (L > hs(16) && DL.pipe !== false) { let r = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L; text(LT, (a.x + b.x) / 2 - uy * hs(2.6), (a.y + b.y) / 2 + ux * hs(2.6), hs(2.3 * TS), (q.dia || 375) + ' ' + (q.mat || 'RCP') + (q.grade != null && isFinite(q.grade) ? ' @ ' + (q.grade * 100).toFixed(2) + '%' : ''), r); } }
    for (const p of o.drn.pits) {
      const out = (o.drn.pipes || []).find(q => q.us === p.id), inn = (o.drn.pipes || []).find(q => q.ds === p.id), nb = out ? byId.get(out.ds) : inn ? byId.get(inn.us) : null, an = (nb ? Math.atan2(nb.y - p.y, nb.x - p.x) : 0) - (+p.rot || 0) * Math.PI / 180, c = Math.cos(an), sn = Math.sin(an);
      const sy = pitSymbol(p, (out || inn || {}).dia), G = P2 => P2.map(([u, v]) => [p.x + u * c - v * sn, p.y + u * sn + v * c]);
      if (sy.dot) circle(LP, p.x, p.y, 0.15); else { for (const cl of sy.closed) poly(LP, G(cl), true); for (const r of sy.circ) circle(LP, p.x, p.y, r); for (const l of sy.open.concat(sy.fine, sy.heavy)) poly(LP, G(l), false); }
      const DL = o.drnLay || {}, lines = DL.names !== false ? [p.name || ''] : []; if (o.drnLevels !== false) { if (p.sl != null && isFinite(p.sl)) lines.push('SL ' + p.sl.toFixed(2)); const il = p.ilOut != null ? p.ilOut : p.ilIn; if (il != null && isFinite(il)) lines.push('IL ' + il.toFixed(2)); }
      const off = Math.max(hs(2.6), sy.ext + hs(1.4)), cT = Math.cos(plan.theta), sT = Math.sin(plan.theta);
      lines.forEach((t, i) => { const dx = off, dy = off * 0.6 - i * hs(2.6 * TS * 1.15); text(LT, p.x + dx * cT - dy * sT + hs(2.6 * TS) * 0 , p.y + dx * sT + dy * cT, hs(2.6 * TS), t, thdG); });
    }
    // the same network in 3D: each line as a 3D polyline on its inverts, and the pits and pipes as ACIS solids (both layers off when the file opens; the plan above stays flat at elevation 0)
    const L3 = 'PR_SW_INVERT_3D', LS = 'PR_SW_SOLIDS_3D'; COLORS[L3] = COLORS[LS] = 5;
    const N3 = drn3D(o.drn), now = new Date(), bUsed = new Set();
    for (const s of N3.strings) poly3(L3, s, false);
    for (const S of N3.solids) {
      let sat; try { const g = S.build(), V = g.V.map(q => [q[0] - S.org[0], q[1] - S.org[1], q[2] - S.org[2]]); sat = satBody(V, g.F, now); } catch (e) { continue; }   // (a solid that would not close is left out rather than written broken)
      let nm = ('GW_SW_' + S.name).toUpperCase().replace(/[^A-Z0-9_-]+/g, '_').slice(0, 64), b0 = nm, i = 2; while (bUsed.has(nm)) nm = b0 + '_' + i++; bUsed.add(nm);
      const rh = HD(), bh = HD();
      BREC.push('0', 'BLOCK_RECORD', '5', rh, '330', '9', '100', 'AcDbSymbolTableRecord', '100', 'AcDbBlockTableRecord', '2', nm, '340', '0');
      BLK.push('0', 'BLOCK', '5', bh, '330', rh, '100', 'AcDbEntity', '8', '0', '100', 'AcDbBlockBegin', '2', nm, '70', '0', '10', '0.0', '20', '0.0', '30', '0.0', '3', nm, '1', '');
      BLK.push('0', '3DSOLID', '5', HD(), '330', rh, '100', 'AcDbEntity', '8', LS, '100', 'AcDbModelerGeometry', '70', '1');
      for (const raw of sat) { const ln = satEnc(raw); BLK.push('1', ln.slice(0, 255)); for (let t = ln.slice(255); t.length; t = t.slice(255)) BLK.push('3', t.slice(0, 255)); }
      BLK.push('0', 'ENDBLK', '5', HD(), '330', rh, '100', 'AcDbEntity', '8', '0', '100', 'AcDbBlockEnd');
      used.set(LS, 1); E.push('0', 'INSERT', '5', HD(), '330', MS, '100', 'AcDbEntity', '8', LS, '100', 'AcDbBlockReference', '2', nm, '10', f(S.org[0]), '20', f(S.org[1]), '30', f(S.org[2]), '41', '1.0', '42', '1.0', '43', '1.0', '50', '0.0');
    }
  }
  for (const s of o.shapes || []) {   // drawn markup: lines, polylines, polygons and circles, on a layer for each colour (impervious areas, in drainage mode, on the drainage layer)
    if (s && s.usvc) continue;   // (drawn-in services are written with the services)
    if (s && (s.pad || s.fl || s.dpave)) continue;   // (earthworks pads and feature lines are written with the earthworks, at their levels)
    if (!s || !s.pts || s.pts.length < 2 || ((s.imp || s.cat) && !o.drain && !(s.cat && o.drainCats) && !(s.imp && o.impShow))) continue;
    if (s.struct) {   // a structure drawn or edited by the person goes on the building layer
      if (o.buildings !== false && s.type === 'polygon' && s.pts.length >= 3) { poly('E_BLDG', s.pts, true); if (hasAreaLbl(s)) { const lp = shapeLabelPt(s); text('E_BLDG', lp[0], lp[1], hs(4.2 * TS), areaLabel(shapeArea(s), s.au), thdG); } }
      continue;
    }
    if (s.cat) {   // drainage catchment: transparent blue hatch, thick dashed outline, the name and the area
      const L = isExtCat(s) ? 'E_DRAIN CATCH EXT' : isExCat(s) ? 'E_DRAIN CATCH EXIST' : 'E_DRAIN CATCH', cs = catSty(s);
      if (!cs.custom) { mHatch(L, [s.pts], cs.fa); polyLT(L, s.pts, dashed('CATCHMENT-DASH', 'Drainage catchment boundary', [5, -2.4], false)); }
      else {   // changed in Properties: the fill in its own true colour, the outline in its own index colour, weight and line type
        mHatch(L, [s.pts], cs.fa, cs.fill); used.set(L, 1); const aci = s.cl ? (MARK_ACI[s.cl] || 7) : null, lw = Math.round(cs.w * 100 / 5) * 5;
        E.push('0', 'LWPOLYLINE', '5', HD(), '330', MS, '100', 'AcDbEntity', '8', L, '6', cs.dash ? dashed('CATCHMENT-DASH', 'Drainage catchment boundary', [5, -2.4], false) : 'CONTINUOUS', ...(aci ? ['62', String(aci)] : []), '370', String(Math.min(211, Math.max(5, lw))), '100', 'AcDbPolyline', '90', String(s.pts.length), '70', '1');
        for (const p of s.pts) E.push('10', f(p[0]), '20', f(p[1]));
      }
      const lp = shapeLabelPt(s), cT = Math.cos(plan.theta), sT = Math.sin(plan.theta), hh = hs(4.8 * TS), up = [-sT, cT], two = !!s.area;
      text(L, lp[0] + up[0] * (two ? hh * 0.3 : -hh * 0.3), lp[1] + up[1] * (two ? hh * 0.3 : -hh * 0.3), hh, s.name || '', thdG);
      if (two) text(L, lp[0] - up[0] * hh * 1.0, lp[1] - up[1] * hh * 1.0, hs(4.0 * TS), areaLabel(shapeArea(s), s.au), thdG);
      if (s.showFi !== false && catFiOf(model, o, s) != null) { const dn = two ? 2.0 : 1.2; text(L, lp[0] - up[0] * hh * dn, lp[1] - up[1] * hh * dn, hs(4.0 * TS), 'FI ' + catFiOf(model, o, s).toFixed(2), thdG); }
      if (hasTcPath(s)) {   // the flow path used for the time of concentration, with its length, grade and tc
        const LT = 'E_DRAIN TC PATH', P = s.qpt.path; if (COLORS[LT] == null) { COLORS[LT] = COLORS[L] != null ? COLORS[L] : 1; LWT[LT] = 35; }
        poly(LT, P, false, 0, dashed('TC-PATH-DASH', 'Time of concentration flow path', [2.2, -1.1], false)); const m2 = P[Math.floor(P.length / 3)]; text(LT, m2[0], m2[1], hs(3.2 * TS), tcPathLabel(s.qpt), thdG); }
      continue;
    }
    const cKey = String(s.col in MARK_COL ? s.col : 'red'), L = s.imp ? 'E_DRAIN PAVE' : 'E_MARKUP ' + (mlName(s, o) ? mlName(s, o) + ' ' : '') + cKey.toUpperCase();   // a markup layer of its own: E_MARKUP <LAYER> <COLOUR>
    if (!s.imp && COLORS[L] == null) { COLORS[L] = MARK_ACI[cKey]; LWT[L] = 35; }
    const fa = markupFillA(s);
    const frgb = s.fc && s.fc !== s.col && MARK_COL[s.fc] ? MARK_COL[s.fc] : undefined;   // a fill in its own colour (true colour on the hatch)
    if (fa) { if (s.type === 'circle') mHatch(L, [{ circle: [s.pts[0][0], s.pts[0][1], Math.hypot(s.pts[1][0] - s.pts[0][0], s.pts[1][1] - s.pts[0][1])] }], fa, frgb); else mHatch(L, [effPts(s)], fa, frgb); }
    const gS = plan.D / 1000;   // sheet mm to ground metres
    if (s.type === 'circle') circle(L, s.pts[0][0], s.pts[0][1], Math.hypot(s.pts[1][0] - s.pts[0][0], s.pts[1][1] - s.pts[0][1]));
    else if (s.type === 'arc') poly(L, s.pts.length >= 3 ? arcPts(s.pts[0], s.pts[1], s.pts[2]) : s.pts, false);
    else if (s.type === 'arrow') { const [ht, hsz] = arrowTip(s), H = headGeom(s.pts[0], s.pts[1], arrowLen(s) * hsz * gS, ht, true); poly(L, [s.pts[0], H.end], false); for (const st of H.strokes) poly(L, st, false); for (const t of H.fills) mHatch(L, [t], 1); for (const c of H.dots) mHatch(L, [{ circle: c }], 1); }
    else if (s.type === 'dim') {
      const Q = dimParts(s.pts[0], s.pts[1], s.pts[2] || null, gS, s.w, ...arrowTip(s), true), a = Q.A1, b = Q.B1;
      poly(L, [Q.E1, Q.E2], false); for (const h of Q.heads) poly(L, h, false); for (const lg of Q.legs) poly(L, lg, false); for (const t of Q.hfill) mHatch(L, [t], 1); for (const c of Q.hdots) mHatch(L, [{ circle: c }], 1);
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, fl = (((ang - thdG) % 360) + 360) % 360, upS = fl > 90 && fl < 270 ? -1 : 1, Lg = Q.L || 1, nx = -(b[1] - a[1]) / Lg * upS, ny = (b[0] - a[0]) / Lg * upS;   // (nx, ny): the "up" side of the upright text, on the ground
      const g = (3.6 * TS * 0.35 + (+s.w || 0.35)) * gS, mid = 3.6 * TS * 0.36 * gS, below = Q.away && Q.away[0] * nx + Q.away[1] * ny < 0, off = below ? -(g + mid) : g + mid;   // TEXT is centred on its middle
      text(L, (a[0] + b[0]) / 2 + nx * off, (a[1] + b[1]) / 2 + ny * off, hs(3.6 * TS), dimText(s), ang);
    }
    else poly(L, hasFil(s) ? filletPts(s.pts, s.type === 'polygon' || s.type === 'rect', s.fr, null, true).pts : s.pts, s.type === 'polygon' || s.type === 'rect');   // rounded corners as true arcs
    if (hasAreaLbl(s)) { const lp = shapeLabelPt(s); text(L, lp[0], lp[1], hs(4.2 * TS), areaLabel(shapeArea(s), s.au), thdG); }
  }
  ovList(o).forEach((ov, oi) => { if (ov.show === false || model.locality || ov.doc.raster) return;   // each overlay: lines, hatches and text on its own layers, in ground coordinates
  {   // the proposed site plan: lines, hatches and text on their own layers, in ground coordinates
    const sfx = oi ? ' ' + (oi + 1) : '', T = ov.T, G = (x, y) => ovToGround(T, x, y), LP = 'P_PROPOSED' + sfx, LH = 'P_PROPOSED' + sfx + ' HATCH', LT = 'P_PROPOSED' + sfx + ' TEXT';
    const aci = ovNearAci(ov.lineCol, 6), LC = 'P_PROPOSED' + sfx + ' CONT', LCT = 'P_PROPOSED' + sfx + ' CONT TEXT', aciC = ovNearAci(ov.contCol, aci);   // the forced colour, as the nearest AutoCAD colour index; the contours can have their own
    COLORS[LP] = aci; COLORS[LH] = aci; COLORS[LT] = aci; COLORS[LC] = aciC; COLORS[LCT] = aciC; LWT[LP] = 18; LWT[LC] = 13;
    for (const p of ovVisible(ov)) {
      if (p.k === 'f') mHatch(LH, p.L.map(r => r.map(q => G(q[0], q[1]))), p.a);
      else if (p.k === 'p') poly(p.ct ? LC : LP, p.P.map(q => G(q[0], q[1])), p.c);
      else {   // the DXF text is centred on its point, so the anchor is moved to the middle of the text
        const g = G(p.x, p.y), hh = p.h * T.s, ang = p.r + T.r, ca = Math.cos(ang), sa = Math.sin(ang), up = p.va === 't' ? -0.5 : p.va === 'm' ? 0 : 0.5;
        ovCtText(p, ov).split('\n').forEach((ln, i) => { const w = helvW(ln, hh), sh = p.al === 'c' ? 0 : p.al === 'r' ? -w / 2 : w / 2, dn = up * hh - i * hh * 1.5; text(p.ct ? LCT : LT, g[0] + ca * sh - sa * dn, g[1] + sa * sh + ca * dn, hh, ln, ang * 180 / Math.PI); });
      }
    }
  } });
  if (o.drain && !model.locality && PG.mode !== 'map') {   // drainage catchments: the hatching as lines on a layer for each catchment
    const pnD = o.pan || [0, 0], tfD = makeTransform(Object.assign({}, plan, { panX: pnD[0], panY: pnD[1] })), kD = 1000 / D, cD = Math.cos(plan.theta), sD = Math.sin(plan.theta);
    const gD = (X, Y) => { const u = (X - PG.cx - pnD[0]) / kD, v = (PG.cy + pnD[1] - Y) / kD; return [plan.cx + cD * u - sD * v, plan.cy + sD * u + cD * v]; };
    const dcx = drainCatch(model, o, tfD, PG.map);
    if (dcx) for (const [key, L] of [['bld', 'E_DRAIN ROOF'], ['imp', 'E_DRAIN PAVE'], ['bal', 'E_DRAIN GROUND']]) for (const P of dcx.geoms[key]) mHatch(L, P.map(r => r.slice(0, -1).map(p => gD(p[0], p[1]))), DR_ALPHA[key]);   // each catchment as a transparent solid hatch (outer ring + holes)
  }
  { // PBG title block, drawn from the same primitives (measured from the PBG template) that the web display and PDF use
    const svg = buildSVG(model, o), T = model.titles || {}, it = pbgItems(T, D), TX = v => v + PBG.dx, TY = v => v + PBG.dy;
    {   // property connection notes: the same boxes, leaders and arrowheads as on the web plan (placed there), moved to ground coordinates
      const mms = [...svg.matchAll(/<g id="(?:connnotes|drainnote)"[^>]*data-notes="([^"]*)"/g)];
      if (mms.length) {
        let nd = []; for (const mm of mms) { try { nd = nd.concat(JSON.parse(mm[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'))); } catch (e) { /* skip */ } }
        const NL = 'E_SERV_NOTES', kq = 1000 / D, cq = Math.cos(plan.theta), sq = Math.sin(plan.theta), pn = o.pan || [0, 0];
        const g2 = (X, Y) => { const u = (X - PG.cx - pn[0]) / kq, v = (PG.cy + pn[1] - Y) / kq; return [plan.cx + cq * u - sq * v, plan.cy + sq * u + cq * v]; };
        const solid = (a1, b1, c1, LL) => { LL = LL || NL; used.set(LL, 1); E.push('0', 'SOLID', '5', HD(), '330', MS, '100', 'AcDbEntity', '8', LL, '100', 'AcDbTrace', '10', f(a1[0]), '20', f(a1[1]), '30', '0', '11', f(b1[0]), '21', f(b1[1]), '31', '0', '12', f(c1[0]), '22', f(c1[1]), '32', '0', '13', f(c1[0]), '23', f(c1[1]), '33', '0'); };
        for (const n of nd) {
          const NL = n.dr ? 'E_DRAIN NOTES' : 'E_SERV_NOTES';   // the drainage catchment callout has its own (blue) layer
          const S = n.st || {}, tcol = S.fcol && S.fcol !== '#000000' ? parseInt(S.fcol.slice(1), 16) : null, bold = !!S.b, shift = S.sup ? -0.28 * (n.fsBox || n.fs) : S.sub ? 0.22 * (n.fsBox || n.fs) : 0;
          if (n.bg && n.bg !== '#ffffff') mHatch('E_NOTES_FILL', [[g2(n.x0, n.y0), g2(n.x1, n.y0), g2(n.x1, n.y1), g2(n.x0, n.y1)]], S.fillOp != null ? +S.fillOp / 100 : 1, n.bg);   // a coloured callout background, under its text
          poly(NL, [g2(n.x0, n.y0), g2(n.x1, n.y0), g2(n.x1, n.y1), g2(n.x0, n.y1)], true);
          if (!n.dr && !n.tb) {
            const ln = Math.hypot(n.E[0] - n.p[0], n.E[1] - n.p[1]) || 1, ux = (n.E[0] - n.p[0]) / ln, uy = (n.E[1] - n.p[1]) / ln, bm = [n.p[0] + ux * n.ah, n.p[1] + uy * n.ah];
            poly(NL, [g2(bm[0], bm[1]), g2(n.E[0], n.E[1]), g2(n.side > 0 ? n.x0 : n.x1, n.E[1])], false);
            solid(g2(n.p[0], n.p[1]), g2(bm[0] - uy * n.aw, bm[1] + ux * n.aw), g2(bm[0] + uy * n.aw, bm[1] - ux * n.aw), NL);
          }
          n.lines.forEach((l, i) => { const w = helvW(l, n.fs, bold), base = n.y0 + n.pad + n.fs * 0.72 + i * n.lh + shift, cx = S.al === 'c' ? (n.x0 + n.x1) / 2 : S.al === 'r' ? n.x1 - n.pad - w / 2 : n.x0 + n.pad + (n.dr && n.sc[i] ? n.sw + 2 * TS : 0) + w / 2, c = g2(cx, base - n.fs * 0.36);
            if (l && S.u) poly(NL, [g2(cx - w / 2, base + n.fs * 0.14), g2(cx + w / 2, base + n.fs * 0.14)], false); if (l && S.s) poly(NL, [g2(cx - w / 2, base - n.fs * 0.33), g2(cx + w / 2, base - n.fs * 0.33)], false);
            if (n.dr && n.sc[i]) { const sh = n.fs * 0.78, sy = base - sh + 0.1, sx = n.x0 + n.pad, q = [g2(sx, sy), g2(sx + n.sw, sy), g2(sx + n.sw, sy + sh), g2(sx, sy + sh)]; poly(NL, q, true); mHatch(n.sc[i] === 'bal' ? 'E_DRAIN GROUND' : n.sc[i] === 'imp' ? 'E_DRAIN PAVE' : 'E_DRAIN ROOF', [q], DR_ALPHA[n.sc[i]] + 0.2); } text(NL, c[0], c[1], hs(n.fs * 0.8), l, plan.theta * 180 / Math.PI, 0, tcol); });
        }
      }
    }
    if (PG.clean) { const q = PG.outer; pPoly('SHEET-BORDER', [[q.x, SHEET_H - q.y - q.h], [q.x + q.w, SHEET_H - q.y - q.h], [q.x + q.w, SHEET_H - q.y], [q.x, SHEET_H - q.y]], true, 0, null, 0, 0.75); }
    else if (PG.customTB) {   // your own title block, in paper space as it was drawn, with its fields filled in
      const tcOf = c => { const v = parseInt(String(c || '#000000').slice(1), 16); return v === 0xffffff || isNaN(v) ? null : v; }, YY = y => SHEET_H - y;
      for (const p of PG.customTB.prims) {
        if (p.k === 'p') pPoly('TITLEBLOCK', p.P.map(q => [q[0], YY(q[1])]), p.c, 0, null, p.w, 0, tcOf(p.col));
        else if (p.k === 'f') pHatch('TITLEBLOCK', p.L.map(r => r.map(q => [q[0], YY(q[1])])), 7, p.a < 1 ? p.a : null, tcOf(p.col));
        else { const v = tbText(p, T, D); if (!v.s) continue; const fs = p.h / 0.716, r = (p.r || 0) * Math.PI / 180, dy = p.va === 't' ? -p.h : p.va === 'm' ? -p.h / 2 : 0;
          String(v.s).split('\n').forEach((ln, i) => { const off = -dy + i * fs * 1.25, x = p.x - Math.sin(r) * off, y = p.y + Math.cos(r) * off; pText('TITLEBLOCK', 'TB-TEXT', x, YY(y), p.h, ln, p.al === 'c' ? 'middle' : p.al === 'r' ? 'end' : 'start', -(p.r || 0), 0, 0, tcOf(p.col)); }); }
      }
    }
    else {
    PT = BF;   // the frame, headings, logo and notes are collected into one block
    for (const l of it.L) pLine('TITLEBLOCK', TX(l.x1), TY(l.y1), TX(l.x2), TY(l.y2), Math.round(l.w * 100), l.grey ? 251 : 0);
    for (const r of it.R) { const x = TX(r.x), y = TY(r.y); pPoly('TITLEBLOCK', [[x, y], [x + r.w, y], [x + r.w, y + r.h], [x, y + r.h]], true, 0, null, r.lw >= 0.5 ? 0 : Math.round(r.lw * 100), r.lw >= 0.5 ? r.lw : 0); }
    for (const fl of it.F) { const x = TX(fl.x), y = TY(fl.y); pSolid('TITLEBLOCK', [[x, y + fl.h], [x + fl.w, y + fl.h], [x, y], [x + fl.w, y]], 7); }
    pHatch('TITLEBLOCK', pbgLogoPaths().map(p => p.pts.map(q => [TX(q[0]), TY(q[1])])), 7);   // logo: black block with the lettering knocked out
    for (const c of it.C) pDisc('TITLEBLOCK', TX(c.x), TY(c.y), c.r, c.rgb);
    for (const t of it.X) if (!t.tag) pText('TITLEBLOCK', t.b ? 'TB-TEXT-BOLD' : 'TB-TEXT', TX(t.x), TY(t.y) - t.h / 2, t.h, t.s, t.a === 'c' ? 'middle' : t.a === 'r' ? 'end' : 'start', 0, 0, t.i ? 12 : 0, t.col ? 16777215 : null);
    PT = P2;
    // Two blocks: PBG_TITLEBLOCK_FRAME (frame + headings + logo + notes + scale bar) and PBG_TITLEBLOCK_INFO (every information field as an attribute: edit them with ATTEDIT / the properties palette)
    const defBlock = (name, ents) => {
      const rh = HD(), bh = HD(), eh = HD();
      BREC.push('0', 'BLOCK_RECORD', '5', rh, '330', '9', '100', 'AcDbSymbolTableRecord', '100', 'AcDbBlockTableRecord', '2', name, '340', '0');
      BLK.push('0', 'BLOCK', '5', bh, '330', rh, '100', 'AcDbEntity', '8', '0', '100', 'AcDbBlockBegin', '2', name, '70', '0', '10', '0.0', '20', '0.0', '30', '0.0', '3', name, '1', '');
      for (let i = 0; i < ents.length; i += 2) { if (ents[i] === '67') continue; BLK.push(ents[i], ents[i] === '330' && ents[i + 1] === PS ? rh : ents[i + 1]); }   // block contents are not paper-space entities and belong to the block record
      BLK.push('0', 'ENDBLK', '5', eh, '330', rh, '100', 'AcDbEntity', '8', '0', '100', 'AcDbBlockEnd');
    };
    const txtHead = (t, attr) => { const x = TX(t.x), y = TY(t.y) - t.h / 2, al = t.a === 'c' ? '1' : t.a === 'r' ? '2' : '0', p0 = al === '0' ? [x, y] : txtStart(x, y, t.h, attr, 0, +al, 0, 0.9665, !!t.b);
      return ['100', 'AcDbText', '10', pf(p0[0]), '20', pf(p0[1]), '30', '0', '40', pf(t.h), '1', dxfAscii(attr), '41', '0.9665', ...(t.i ? ['51', '12'] : []), '7', t.b ? 'TB-TEXT-BOLD' : 'TB-TEXT', ...(al !== '0' ? ['72', al, '11', pf(x), '21', pf(y), '31', '0'] : [])]; };
    const fieldPrompt = tag => tag.replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase());
    const defs = [];
    for (const t of it.A) defs.push('0', 'ATTDEF', '5', HD(), '330', PS, '100', 'AcDbEntity', '8', 'TITLEBLOCK', ...txtHead(t, t.s), '100', 'AcDbAttributeDefinition', '3', fieldPrompt(t.tag), '2', t.tag, '70', '0');
    defBlock('PBG_TITLEBLOCK_FRAME', BF); defBlock('PBG_TITLEBLOCK_INFO', defs);
    const insert = (name, withAttr) => { const ih = HD(); PT.push('0', 'INSERT', '5', ih, '330', PS, '100', 'AcDbEntity', '67', '1', '8', 'TITLEBLOCK', '100', 'AcDbBlockReference', ...(withAttr ? ['66', '1'] : []), '2', name, '10', '0.0', '20', '0.0', '30', '0.0'); return ih; };
    insert('PBG_TITLEBLOCK_FRAME', false);
    { const ih = insert('PBG_TITLEBLOCK_INFO', true);
      for (const t of it.A) PT.push('0', 'ATTRIB', '5', HD(), '330', PS, '100', 'AcDbEntity', '67', '1', '8', 'TITLEBLOCK', ...txtHead(t, t.s), '100', 'AcDbAttribute', '2', t.tag, '70', '0');
      PT.push('0', 'SEQEND', '5', HD(), '330', ih, '100', 'AcDbEntity', '67', '1', '8', 'TITLEBLOCK'); }
    }
    // north arrow (turns with the plan)
    PT = P3;
    const M = PG.map, obst = [];   // obst: boxes drawn over the map window (legend, site details, north arrow) that the model viewport must not show through

    const CX = PG.north.x, CY = PG.north.y, th = plan.theta, cs = Math.cos(th), sn = Math.sin(th), NK = PG.north.k || 1;
    const rp = (x, y) => [CX + (x * cs - y * sn) * NK, SHEET_H - (CY + (x * sn + y * cs) * NK)];
    obst.push([CX - 20.4 * NK, SHEET_H - CY - 20.4 * NK, CX + 20.4 * NK, SHEET_H - CY + 20.4 * NK]);
    { const ring = []; for (let q = 0; q < 48; q++) ring.push(rp(18.9 * Math.cos(q * Math.PI / 24), 18.9 * Math.sin(q * Math.PI / 24))); pWipe(ring); pPoly('NORTH-ARROW', ring, true, 7, null, 25); }
    pSolid('NORTH-ARROW', [rp(0, -6.48), rp(-6.12, 13.32), rp(0, 8.64)], 7); pPoly('NORTH-ARROW', [rp(0, -6.48), rp(6.12, 13.32), rp(0, 8.64)], true, 7, null, 25);
    { const nt = rp(0, -10.08); pText('NORTH-ARROW', 'TB-TEXT-BOLD', nt[0], nt[1], 5.4 * NK, 'N', 'middle', -th * 180 / Math.PI); }
    // legend (same content as the web display), top left of the map
    const lgAll = [...svg.matchAll(/<g id="(?:svclegend|svcinfo|svcframe|svcdrain|svccat|svctable)"[^>]*>([\s\S]*?)<\/g>/g)].map(q => q[1]).join(''), lg = lgAll ? [null, lgAll] : null;
    if (lg) {
      const LT_PS = { long: dashed('PBG-PROPERTY-PS', 'Existing property boundary (sheet units)', LT_LONG, true), lot: dashed('DASHDOT2-PS', 'Dash dot (.5x), sheet units', [2.5, -1.25, 0, -1.25], true), short: dashed('PBG-KERB-PS', 'Existing kerb (sheet units)', LT_SHORT, true), kerb: dashed('PBG-KERB-DASHDOT-PS', 'Road kerb dash dot (sheet units)', [3.5, -1, 0.5, -1], true), cont: dashed('PBG-CONTOUR-PS', 'Contour dashed (sheet units)', [6.4, -2.8], true), svc: dashed('PBG-OH-PS', 'Overhead (sheet units)', [2.4, -1.2], true), easement: dashed('PBG-EASEMENT-PS', 'Easement (sheet units)', [5, -1.2, 0.8, -1.2], true) };
      const re2 = /<(rect|text|line)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/text>)/g; let m2;
      while ((m2 = re2.exec(lg[1]))) {
        const t = m2[1], a = attrsOf(m2[2]);
        if (t === 'rect') {
          if (a.stroke === 'none') {   // a filled bar (scale bar segment): a solid hatch; the white backing of the in-line service codes is skipped
            if (a.fill && a.fill !== 'none' && !/^#f{3,6}$/i.test(a.fill)) { const x = +a.x, y = +a.y, w = +a.width, h = +a.height; pHatch('LEGEND', [[[x, SHEET_H - y], [x + w, SHEET_H - y], [x + w, SHEET_H - y - h], [x, SHEET_H - y - h]]], 7); }
            continue;
          }
          const x = +a.x, y = +a.y, w = +a.width, h = +a.height; obst.push([x - 1.5, SHEET_H - y - h - 1.5, x + w + 1.5, SHEET_H - y + 1.5]);
          pWipe([[x - 1, SHEET_H - y + 1], [x + w + 1, SHEET_H - y + 1], [x + w + 1, SHEET_H - y - h - 1], [x - 1, SHEET_H - y - h - 1]]);
          pPoly('LEGEND', [[x, SHEET_H - y], [x + w, SHEET_H - y], [x + w, SHEET_H - y - h], [x, SHEET_H - y - h]], true, 7, null, +a['stroke-width'] >= 0.45 ? 50 : 25);
          if (a.fill && a.fill !== 'none' && /^#/.test(a.fill) && !/^#f{3,6}$/i.test(a.fill)) { const rgb = rgbInt(a.fill); pHatch('LEGEND', [[[x, SHEET_H - y], [x + w, SHEET_H - y], [x + w, SHEET_H - y - h], [x, SHEET_H - y - h]]], 7, a['fill-opacity'] != null ? +a['fill-opacity'] : null, rgb); }
        } else if (t === 'text' && m2[3] != null) {
          if (a['text-anchor'] === 'middle') continue;   // the in-line service code is drawn with the sample line below
          const fs = +a['font-size'] || 3; pText('LEGEND', +a['font-weight'] >= 600 ? 'TB-TEXT-BOLD' : 'TB-TEXT', +a.x, SHEET_H - +a.y, +(fs * PBG.CAP).toFixed(2), unesc(m2[3]), 'start', 0, a['data-manual'] || /italic/.test(m2[2]) ? 5 : null, a['data-manual'] || /italic/.test(m2[2]) ? 12 : null, a['data-manual'] ? rgbInt(a.fill) : null);
        } else if (t === 'line') {
          const x1 = +a.x1, x2 = +a.x2, y = SHEET_H - +a.y1, xm = (x1 + x2) / 2, lw = Math.round(+a['stroke-width'] * 100) || 25;
          if (a['data-code']) {
            const gw = helvW(a['data-code'], 3.3) / 2 * PBG.NARROW + 1.2, oh = /dasharray/.test(m2[2]);
            const sa = SERV_ACI, tcL = rgbInt(a.stroke);   // the service colour, as on the plan
            pPoly('LEGEND', [[x1, y], [xm - gw, y]], false, sa, oh ? LT_PS.svc : null, 25, null, tcL); pPoly('LEGEND', [[xm + gw, y], [x2, y]], false, sa, oh ? LT_PS.svc : null, 25, null, tcL);
            pText('LEGEND', 'TB-TEXT', xm, y - 0.8, 2.4, unesc(a['data-code']), 'middle', 0, sa, null, tcL);
          } else { const dl = a['data-lt'], site = dl === 'solid' && lw >= 70, lot = dl === 'solid' && !site; pPoly('LEGEND', [[x1, y], [x2, SHEET_H - +a.y2]], false, dl === 'flow' ? 5 : site ? 3 : (lot || dl === 'kerb' || dl === 'cont') ? 251 : 7, lot ? LT_PS.lot : LT_PS[dl] || null, Math.min(70, lw)); }   // site boundary green and other lots' boundaries grey dash-dot, as in the plan
        }
      }
    }
    // the viewport: same window and scale as the web display, looking at the model through the plan's rotation
    const pan = o.pan || [0, 0];
    const tf = makeTransform(Object.assign({}, plan, { panX: pan[0], panY: pan[1] }));
    const c0 = [plan.cx, plan.cy], t0 = tf(c0[0], c0[1]), tx = tf(c0[0] + 1, c0[1]), ty = tf(c0[0], c0[1] + 1);
    const A = [[tx[0] - t0[0], ty[0] - t0[0]], [tx[1] - t0[1], ty[1] - t0[1]]], det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
    const wx = M.x + M.w / 2 - t0[0], wy = M.y + M.h / 2 - t0[1];
    const vcx = c0[0] + (A[1][1] * wx - A[0][1] * wy) / det, vcy = c0[1] + (-A[1][0] * wx + A[0][0] * wy) / det;   // model point at the window centre
    const twist = ((Math.atan2(-(tx[1] - t0[1]), tx[0] - t0[0]) * 180 / Math.PI) % 360 + 360) % 360;                 // how far north-up is turned on the sheet
    const vp = (id, stat, cx, cy, w, h, extra) => {
      used.set('VIEWPORTS', 1); const handle = HD();
      P2.push('0', 'VIEWPORT', '5', handle, '330', PS, '100', 'AcDbEntity', '67', '1', '8', id === 1 ? '0' : 'VIEWPORTS', '100', 'AcDbViewport', '10', pf(cx), '20', pf(cy), '30', '0', '40', pf(w), '41', pf(h), '68', String(stat), '69', String(id), ...extra);
      return handle;
    };
    const dflt = (vc, tgt, vh, tw) => ['12', f5(vc[0]), '22', f5(vc[1]), '13', '0', '23', '0', '14', '10', '24', '10', '15', '10', '25', '10', '16', '0', '26', '0', '36', '1', '17', f5(tgt[0]), '27', f5(tgt[1]), '37', '0', '42', '50', '43', '0', '44', '0', '45', f5(vh), '50', '0', '51', f5(tw), '72', '100'];
    vpMain = vp(1, 1, PG.W / 2, SHEET_H / 2, PG.W * 1.1, SHEET_H * 1.1, dflt([PG.W / 2, SHEET_H / 2], [0, 0], SHEET_H * 1.1, 0).concat(['90', '557088', '1', '', '281', '0', '71', '0', '74', '0']));
    // the model viewport is clipped (non-rectangular) so it does not run underneath the legend, site details boxes or north arrow
    const GAP = PG.mode === 'map' ? 2 : PG.gap, VW = M.w - 2 * GAP, VH = M.h - 2 * GAP;   // the gap between the viewport edge and the frame around the map (same as the web plan)
    const clip = viewportClip([M.x + GAP, SHEET_H - M.y - M.h + GAP, M.x + M.w - GAP, SHEET_H - M.y - GAP], obst);
    let vpFlags = ['90', '0'];
    if (clip) {
      const ch = HD();
      P2.push('0', 'LWPOLYLINE', '5', ch, '330', PS, '100', 'AcDbEntity', '67', '1', '8', 'VIEWPORTS', '100', 'AcDbPolyline', '90', String(clip.length), '70', '1');
      for (const q of clip) P2.push('10', pf(q[0]), '20', pf(q[1]));
      vpFlags = ['90', '98304', '340', ch];   // 65536 = non-rectangular clip, 32768 always set; 340 = the clipping outline
    }
    const vt = LD ? toL(vcx, vcy) : [vcx, vcy];   // (in a local datum: the same view, looking at the local coordinates)
    vp(2, 2, M.x + M.w / 2, SHEET_H - (M.y + M.h / 2), VW, VH, dflt([0, 0], vt, VH * D / 1000 * LDk, ((twist + LDr) % 360 + 360) % 360).concat(vpFlags, ['1', '', '281', '0', '71', '0', '74', '0']));
  }

  if (LD) {   // every model-space point taken into the local datum: positions moved, angles turned, sizes scaled (a hatch's elevation point and a 3D polyline's header point stay as they are)
    let ent = '', firstPt = false; const ff = v => (Math.abs(v) >= 1e5 ? v.toFixed(4) : v.toFixed(5));
    for (let i = 0; i + 1 < E.length; i += 2) {
      const c = E[i];
      if (c === '0') { ent = E[i + 1]; firstPt = ent === 'HATCH' || ent === 'POLYLINE'; continue; }
      const n = +c;
      if (n >= 10 && n <= 18 && E[i + 2] === String(n + 10)) { if (firstPt) { firstPt = false; i += 2; continue; } const q = toL(+E[i + 1], +E[i + 3]); E[i + 1] = ff(q[0]); E[i + 3] = ff(q[1]); i += 2; continue; }
      if ((c === '50' && (ent === 'TEXT' || ent === 'ARC' || ent === 'INSERT')) || (c === '51' && ent === 'ARC')) { E[i + 1] = (((+E[i + 1] - LDr) % 360 + 360) % 360).toFixed(6); continue; }   /* (an angle in the drawing's own coordinates is the MGA angle less its rotation) */
      if (LDk !== 1 && ((c === '40' && (ent === 'TEXT' || ent === 'CIRCLE' || ent === 'ARC' || ent === 'LWPOLYLINE')) || ((c === '41' || c === '43') && ent === 'LWPOLYLINE') || ((c === '41' || c === '42' || c === '43') && ent === 'INSERT'))) E[i + 1] = (+E[i + 1] * LDk).toFixed(6);
    }
  }
  // the aerial attached as an image (the DXF exported with the aerial, in MGA): an IMAGE entity first in model space (so it is under everything), with its IMAGEDEF in the
  // image dictionary and the reactor that ties the two together. The picture file sits beside the DXF (a relative path).
  let imgCls = '', imgObj = '', imgDict = '';
  if (o.aerialImg && !LD) {
    const I = o.aerialImg, hI = HD(), hDef = HD(), hRe = HD(), hDict = HD(), hVar = HD(), nm = String(I.name).replace(/\.[^.]+$/, '').replace(/[<>\/\\":;?*|=,]/g, '_'); used.set('E_AERIAL', 1);
    const img = ['0', 'IMAGE', '5', hI, '330', MS, '100', 'AcDbEntity', '8', 'E_AERIAL', '100', 'AcDbRasterImage', '90', '0', '10', f(I.x0), '20', f(I.y0), '30', '0.0', '11', (+I.A).toFixed(8), '21', '0.0', '31', '0.0', '12', '0.0', '22', (+I.Ah).toFixed(8), '32', '0.0',
      '13', String(I.w), '23', String(I.h), '340', hDef, '70', '7', '280', '0', '281', '50', '282', '50', '283', '0', '360', hRe, '71', '1', '91', '2', '14', '-0.5', '24', '-0.5', '14', f5(I.w - 0.5), '24', f5(I.h - 0.5)];
    for (let i = img.length - 1; i >= 0; i--) E.unshift(img[i]);
    imgCls = ['0', 'CLASS', '1', 'IMAGE', '2', 'AcDbRasterImage', '3', 'ISM', '90', '127', '280', '0', '281', '1', '0', 'CLASS', '1', 'IMAGEDEF', '2', 'AcDbRasterImageDef', '3', 'ISM', '90', '0', '280', '0', '281', '0',
      '0', 'CLASS', '1', 'IMAGEDEF_REACTOR', '2', 'AcDbRasterImageDefReactor', '3', 'ISM', '90', '1', '280', '0', '281', '0'].join('\n') + '\n';
    imgDict = ['3', 'ACAD_IMAGE_DICT', '350', hDict, '3', 'ACAD_IMAGE_VARS', '350', hVar].join('\n') + '\n';
    imgObj = ['0', 'DICTIONARY', '5', hDict, '102', '{ACAD_REACTORS', '330', 'A', '102', '}', '330', 'A', '100', 'AcDbDictionary', '281', '1', '3', nm, '350', hDef,
      '0', 'IMAGEDEF', '5', hDef, '102', '{ACAD_REACTORS', '330', hDict, '330', hRe, '102', '}', '330', hDict, '100', 'AcDbRasterImageDef', '90', '0', '1', String(I.name), '10', String(I.w), '20', String(I.h), '11', (+I.A).toFixed(8), '21', (+I.Ah).toFixed(8), '280', '1', '281', '0',
      '0', 'IMAGEDEF_REACTOR', '5', hRe, '330', hI, '100', 'AcDbRasterImageDefReactor', '90', '2', '330', hI,
      '0', 'RASTERVARIABLES', '5', hVar, '102', '{ACAD_REACTORS', '330', 'A', '102', '}', '330', 'A', '100', 'AcDbRasterVariables', '90', '0', '70', '0', '71', '1', '72', '0'].join('\n') + '\n';
  }
  // assemble the file (AutoCAD R2000 ASCII, so that the linetypes can carry text)
  const layerNames = [...used.keys()];
  const LAYERS = [];
  const colOf = n => COLORS[n] != null ? COLORS[n] : /_3D_NODATA$/.test(n) ? 1 : catOfLayer(n) ? SVC_ACI[catOfLayer(n)] : /^E_SERV/.test(n) ? SERV_ACI : 7;
  const trueOf = n => COLORS[n] == null && !/_3D_NODATA$/.test(n) && catOfLayer(n) ? rgbInt(UG[catOfLayer(n)].color) : null;   // red for the no-3D-data lines, otherwise the service colour
  for (const n of layerNames) LAYERS.push('0', 'LAYER', '5', HD(), '330', '1', '100', 'AcDbSymbolTableRecord', '100', 'AcDbLayerTableRecord', '2', n, '70', '0', '62', String(layerOff(n) ? -colOf(n) : colOf(n)), ...(trueOf(n) != null ? ['420', String(trueOf(n))] : []), '6', LT_OF[n] || 'Continuous', ...(n === 'VIEWPORTS' ? ['290', '0'] : []), '370', String(LWT[n] ? snapLw(LWT[n]) : -3), '390', '13');
  const ext = LD ? (() => { const P = [[rect.x0, rect.y0], [rect.x1, rect.y0], [rect.x1, rect.y1], [rect.x0, rect.y1]].map(q => toL(q[0], q[1])); return [Math.min(...P.map(q => q[0])), Math.min(...P.map(q => q[1])), Math.max(...P.map(q => q[0])), Math.max(...P.map(q => q[1]))]; })() : [rect.x0, rect.y0, rect.x1, rect.y1];
  const tok = { '@EMINX': f(ext[0]), '@EMINY': f(ext[1]), '@EMAXX': f(ext[2]), '@EMAXY': f(ext[3]), '@HSEED': (hn + 16).toString(16).toUpperCase(), '@WIPEVARS': HD(), '@VPMAIN': vpMain, '@NLT': String(3 + LTYPES.length), '@NLAY': String(2 + layerNames.length), '@NBR': String(2 + BREC.length / 14) };
  let SK = DXF_SKEL;
  if (imgObj) {   // the image's classes, its entries in the root dictionary and its objects (at the end of the OBJECTS section)
    SK = SK.replace('0\nENDSEC\n0\nSECTION\n2\nTABLES', imgCls + '0\nENDSEC\n0\nSECTION\n2\nTABLES').replace('3\nACAD_GROUP\n350\nC\n', '3\nACAD_GROUP\n350\nC\n' + imgDict);
    const k = SK.lastIndexOf('0\nENDSEC'); SK = SK.slice(0, k) + imgObj + SK.slice(k);
  }
  const sk = SK.replace('70\n2\n0\nBLOCK_RECORD', '70\n@NBR\n0\nBLOCK_RECORD').replace('*Paper_Space\n340\n1E\n0\nENDTAB', '*Paper_Space\n340\n1E\n@@\nBLOCKRECS\n0\nENDTAB').replace('0\nENDBLK\n5\n1D\n330\n1B\n100\nAcDbEntity\n8\n0\n100\nAcDbBlockEnd\n', '0\nENDBLK\n5\n1D\n330\n1B\n100\nAcDbEntity\n8\n0\n100\nAcDbBlockEnd\n@@\nBLOCKDEFS\n').split('\n'), out = LD ? ['999', 'Local coordinates: the drawing coordinates of ' + (LD.name || 'the overlay') + ' (its own datum), placed on ' + crs + ' by fitting it to the site boundary.', '999', 'Rotation from MGA ' + LDr.toFixed(4) + ' deg, scale ' + LDk.toPrecision(6) + ' drawing units per metre. Drawing scale 1:' + D + ' at A1 landscape.'] : ['999', 'Georeferenced: coordinates are real-world eastings / northings (metres) in ' + crs, '999', 'Units: metres. North is up (+Y). Drawing scale 1:' + D + ' at A1 landscape.'];
  for (let i = 0; i < sk.length; i += 2) {
    if (sk[i] === '@@') { const w = sk[i + 1], add = a => { for (let j = 0; j < a.length; j++) out.push(a[j]); };   // one at a time: a big site has far more entries than a function call can take at once
      if (w === 'LTYPES') for (const l of LTYPES) add(l); else if (w === 'LAYERS') add(LAYERS); else if (w === 'BLOCKRECS') add(BREC); else if (w === 'BLOCKDEFS') add(BLK); else { add(E); add(P2); add(P3); } }
    else if (LD && sk[i] === '70' && sk[i - 1] === '$INSUNITS') out.push('70', Math.abs(LDk - 1000) < 200 ? '4' : '6');   // a drawing in millimetres says so
    else out.push(sk[i], Object.prototype.hasOwnProperty.call(tok, sk[i + 1]) ? tok[sk[i + 1]] : sk[i + 1]);
  }
  return out.concat(['0', 'EOF']).join('\n') + '\n';
}

